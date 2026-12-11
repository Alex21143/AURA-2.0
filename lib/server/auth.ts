import crypto from "node:crypto";

/**
 * Personal sign-in for AURA: one passphrase, set by you on the server.
 *
 *   AURA_ACCESS_PASSWORD   the passphrase (server-only; never NEXT_PUBLIC_)
 *   AURA_SESSION_SECRET    random string of at least 32 characters, used to sign the session cookie
 *
 * Signing in sets an HttpOnly cookie holding `v1.<expiry>.<HMAC-SHA256>`. The signature covers the
 * expiry and a hash of the current passphrase, so changing AURA_ACCESS_PASSWORD or
 * AURA_SESSION_SECRET signs every device out. Nothing is stored server-side.
 *
 * Sign-in is REQUIRED when the music comes from private Blob storage, when the app runs on Vercel,
 * or whenever AURA_ACCESS_PASSWORD is set. Without it (local development from ./music) /media is
 * open, as before. When sign-in is required but the two variables aren't set correctly, the music
 * is refused (fail closed) rather than served to anyone.
 */

export const SESSION_COOKIE = "aura_session";
export const SESSION_DAYS = 30;
const MIN_SECRET = 32;

export interface AuthConfig {
  required: boolean;
  /** Both variables are present and valid. */
  configured: boolean;
  /** Why it isn't configured (for logs/docs; never includes the values). */
  problem?: string;
}

const env = (k: string) => (process.env[k] ?? "").trim();

export function authConfig(): AuthConfig {
  const password = env("AURA_ACCESS_PASSWORD");
  const secret = env("AURA_SESSION_SECRET");
  const onVercel = env("VERCEL") === "1";
  const required = !!password || onVercel || mediaStore() === "blob";
  if (!password) return { required, configured: false, problem: "AURA_ACCESS_PASSWORD is not set" };
  if (secret.length < MIN_SECRET) return { required, configured: false, problem: `AURA_SESSION_SECRET must be at least ${MIN_SECRET} characters` };
  return { required, configured: true };
}

/** Where the music comes from: "blob" (private Vercel Blob) or "local" (./music). */
export function mediaStore(): "blob" | "local" {
  const v = env("AURA_MEDIA_STORE").toLowerCase();
  if (v === "blob") return "blob";
  if (v === "local") return "local";
  return env("VERCEL") === "1" ? "blob" : "local";
}

const sha256 = (s: string) => crypto.createHash("sha256").update(s, "utf8").digest();

function sign(payload: string): string {
  const key = env("AURA_SESSION_SECRET");
  const pwHash = sha256(env("AURA_ACCESS_PASSWORD")).toString("base64url");
  return crypto.createHmac("sha256", key).update(`${payload}.${pwHash}`).digest("base64url");
}

/** Constant-time comparison of the submitted passphrase with AURA_ACCESS_PASSWORD. */
export function checkPassword(input: unknown): boolean {
  const cfg = authConfig();
  if (!cfg.configured || typeof input !== "string" || !input) return false;
  return crypto.timingSafeEqual(sha256(input), sha256(env("AURA_ACCESS_PASSWORD")));
}

export function createSessionToken(now = Date.now(), days = SESSION_DAYS): string {
  const exp = Math.floor(now / 1000) + days * 86400;
  const payload = `v1.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined | null, now = Date.now()): boolean {
  if (!token || !authConfig().configured) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1" || !/^\d+$/.test(parts[1])) return false;
  if (Number(parts[1]) * 1000 <= now) return false;
  const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
  const given = Buffer.from(parts[2]);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export type Access = { ok: true } | { ok: false; status: 401 | 503; message: string };

/** The check every protected route makes itself (not left to middleware or deployment protection). */
export function checkAccess(req: Request): Access {
  const cfg = authConfig();
  if (!cfg.required) return { ok: true };
  if (!cfg.configured) return { ok: false, status: 503, message: "Music access isn't set up on this server (see docs/DEPLOY.md)." };
  return verifySessionToken(readCookie(req.headers.get("cookie"), SESSION_COOKIE)) ? { ok: true } : { ok: false, status: 401, message: "Sign in to play your music." };
}

export function isSignedIn(req: Request): boolean {
  return authConfig().configured && verifySessionToken(readCookie(req.headers.get("cookie"), SESSION_COOKIE));
}

/** Set-Cookie value for a new session (or a cleared one). Secure whenever the request came over HTTPS. */
export function sessionCookie(req: Request, value: string | null): string {
  const secure = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const attrs = [`${SESSION_COOKIE}=${value ?? ""}`, "Path=/", "HttpOnly", "SameSite=Lax", value ? `Max-Age=${SESSION_DAYS * 86400}` : "Max-Age=0"];
  if (secure) attrs.push("Secure");
  return attrs.join("; ");
}
