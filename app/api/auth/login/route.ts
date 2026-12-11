import { authConfig, checkPassword, createSessionToken, sessionCookie } from "@/lib/server/auth";

/**
 * POST /api/auth/login  { password }  →  sets the signed, HttpOnly session cookie.
 * Wrong passphrases get the same answer after a short fixed delay (slows guessing a little; the
 * real protection is a long passphrase — see docs/DEPLOY.md).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const FAIL_DELAY_MS = 600;

export async function POST(req: Request) {
  const cfg = authConfig();
  if (!cfg.configured) {
    return Response.json({ ok: false, error: "Sign-in isn't set up on this server. Set AURA_ACCESS_PASSWORD and AURA_SESSION_SECRET (docs/DEPLOY.md)." }, { status: 503, headers: NO_STORE });
  }
  // Only same-origin form posts (no cross-site login forcing).
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return Response.json({ ok: false, error: "Bad origin" }, { status: 403, headers: NO_STORE });

  let password: unknown;
  try {
    const body = (await req.json()) as { password?: unknown };
    password = body?.password;
  } catch {
    password = undefined;
  }
  if (!checkPassword(password)) {
    await new Promise((r) => setTimeout(r, FAIL_DELAY_MS));
    return Response.json({ ok: false, error: "That passphrase isn't right." }, { status: 401, headers: NO_STORE });
  }
  return Response.json({ ok: true }, { status: 200, headers: { ...NO_STORE, "Set-Cookie": sessionCookie(req, createSessionToken()) } });
}
