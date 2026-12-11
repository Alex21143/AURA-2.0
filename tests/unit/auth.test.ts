import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { authConfig, checkAccess, checkPassword, createSessionToken, mediaStore, sessionCookie, verifySessionToken } from "@/lib/server/auth";
import { safeNext } from "@/lib/safeNext";

const KEYS = ["AURA_ACCESS_PASSWORD", "AURA_SESSION_SECRET", "AURA_MEDIA_STORE", "VERCEL"];
const saved: Record<string, string | undefined> = {};
const SECRET = "s".repeat(40);
const signIn = () => {
  process.env.AURA_ACCESS_PASSWORD = "correct horse battery staple";
  process.env.AURA_SESSION_SECRET = SECRET;
};
const req = (cookie?: string, url = "https://aura.example/media/x.mp3") => new Request(url, { headers: cookie ? { cookie } : {} });

beforeEach(() => KEYS.forEach((k) => ((saved[k] = process.env[k]), delete process.env[k])));
afterEach(() => KEYS.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]))));

describe("when sign-in is required", () => {
  it("is open for local development from ./music with no password", () => {
    expect(authConfig().required).toBe(false);
    expect(mediaStore()).toBe("local");
    expect(checkAccess(req()).ok).toBe(true);
  });

  it("is required with a password, on Vercel, or with private Blob storage", () => {
    process.env.AURA_ACCESS_PASSWORD = "x";
    expect(authConfig().required).toBe(true);
    delete process.env.AURA_ACCESS_PASSWORD;
    process.env.VERCEL = "1";
    expect(authConfig().required).toBe(true);
    expect(mediaStore()).toBe("blob");
    delete process.env.VERCEL;
    process.env.AURA_MEDIA_STORE = "blob";
    expect(authConfig().required).toBe(true);
  });

  it("fails closed (503) when required but not set up, or the secret is too short", () => {
    process.env.AURA_MEDIA_STORE = "blob";
    expect(checkAccess(req())).toMatchObject({ ok: false, status: 503 });
    process.env.AURA_ACCESS_PASSWORD = "pw";
    process.env.AURA_SESSION_SECRET = "short";
    expect(checkAccess(req())).toMatchObject({ ok: false, status: 503 });
  });
});

describe("passphrase and session cookie", () => {
  it("accepts only the exact passphrase", () => {
    signIn();
    expect(checkPassword("correct horse battery staple")).toBe(true);
    expect(checkPassword("correct horse battery stapl")).toBe(false);
    expect(checkPassword("")).toBe(false);
    expect(checkPassword(undefined)).toBe(false);
    expect(checkPassword(["correct horse battery staple"])).toBe(false);
  });

  it("signed sessions open /media; missing, forged, tampered and expired ones don't", () => {
    signIn();
    const token = createSessionToken();
    expect(checkAccess(req(`other=1; aura_session=${token}`)).ok).toBe(true);
    expect(checkAccess(req())).toMatchObject({ ok: false, status: 401 });
    expect(checkAccess(req("aura_session=v1.9999999999.forged"))).toMatchObject({ ok: false, status: 401 });
    const [v, exp, sig] = token.split(".");
    expect(verifySessionToken(`${v}.${Number(exp) + 86400}.${sig}`)).toBe(false); // extended expiry
    expect(verifySessionToken(createSessionToken(Date.now() - 31 * 86400_000))).toBe(false); // expired
  });

  it("changing the passphrase or the secret signs every device out", () => {
    signIn();
    const token = createSessionToken();
    process.env.AURA_ACCESS_PASSWORD = "a new passphrase";
    expect(verifySessionToken(token)).toBe(false);
    signIn();
    expect(verifySessionToken(token)).toBe(true);
    process.env.AURA_SESSION_SECRET = "t".repeat(40);
    expect(verifySessionToken(token)).toBe(false);
  });

  it("the cookie is HttpOnly, SameSite=Lax, Secure over HTTPS, and expires", () => {
    signIn();
    const c = sessionCookie(req(), "abc");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Secure");
    expect(c).toContain(`Max-Age=${30 * 86400}`);
    expect(sessionCookie(req(undefined, "http://localhost:3000/"), "abc")).not.toContain("Secure");
    expect(sessionCookie(req(), null)).toContain("Max-Age=0");
  });
});

describe("safeNext", () => {
  it("only follows same-site paths", () => {
    expect(safeNext("/albums/x?y=1")).toBe("/albums/x?y=1");
    for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "/signin?next=/"]) expect(safeNext(bad)).toBe("/");
  });
});
