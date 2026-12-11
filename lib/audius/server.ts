/**
 * Server-side Audius REST client. Keys never reach the browser:
 *  - AUDIUS_API_KEY      (optional) public app key; sent as `api_key`
 *  - AUDIUS_BEARER_TOKEN (optional) secret; sent as `Authorization: Bearer` — server only
 * With neither, requests identify the app with `app_name` (Audius' legacy keyless mode; whether
 * it is still accepted must be confirmed with the live test — see docs).
 */

export const AUDIUS_API = (process.env.AUDIUS_API_URL || "https://api.audius.co/v1").replace(/\/$/, "");
export const APP_NAME = (process.env.AUDIUS_APP_NAME || "AURA").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || "AURA";

export const audiusApiKey = () => {
  const v = (process.env.AUDIUS_API_KEY ?? "").trim();
  return /^[A-Za-z0-9_-]{8,128}$/.test(v) ? v : undefined;
};
const bearer = () => {
  const v = (process.env.AUDIUS_BEARER_TOKEN ?? "").trim();
  return v.length >= 8 ? v : undefined;
};

export class AudiusError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "AudiusError";
  }
}

/* ── per-instance rate limiter: stays well under the free plan's 10 req/s ── */
const MAX_PER_SECOND = Number(process.env.AUDIUS_MAX_RPS) > 0 ? Number(process.env.AUDIUS_MAX_RPS) : 6;
let windowStart = 0;
let windowCount = 0;
async function takeToken() {
  for (let i = 0; i < 20; i++) {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      windowStart = now;
      windowCount = 0;
    }
    if (windowCount < MAX_PER_SECOND) {
      windowCount++;
      return;
    }
    await new Promise((r) => setTimeout(r, 1000 - (now - windowStart) + 5));
  }
  throw new AudiusError(429, "Local rate limit");
}

export function audiusUrl(path: string, params: Record<string, string | number | boolean | undefined> = {}) {
  const url = new URL(`${AUDIUS_API}${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  url.searchParams.set("app_name", APP_NAME);
  const key = audiusApiKey();
  if (key) url.searchParams.set("api_key", key);
  return url;
}

export interface FetchOpts {
  /** Next data-cache lifetime in seconds. */
  revalidate?: number;
  timeoutMs?: number;
  retries?: number;
}

/** GET an Audius endpoint and return its `data` field. Retries once on 429/5xx/network with backoff. */
export async function audiusGet<T>(path: string, params: Record<string, string | number | boolean | undefined> = {}, opts: FetchOpts = {}): Promise<T> {
  const { revalidate = 300, timeoutMs = 8000, retries = 1 } = opts;
  const url = audiusUrl(path, params);
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = bearer();
  if (token) headers.Authorization = `Bearer ${token}`;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 250 * 2 ** attempt + Math.random() * 150));
    try {
      await takeToken();
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs), next: { revalidate } });
      if (res.status === 404) throw new AudiusError(404, "Not found");
      if (!res.ok) {
        const err = new AudiusError(res.status === 429 ? 429 : res.status >= 500 ? 502 : res.status, `Audius ${res.status}`);
        if (res.status === 429 || res.status >= 500) {
          lastErr = err;
          continue;
        }
        throw err;
      }
      const body = (await res.json()) as { data?: T } | null;
      if (!body || !("data" in body)) throw new AudiusError(502, "Malformed Audius response");
      return body.data as T;
    } catch (err) {
      if (err instanceof AudiusError && err.status !== 429 && err.status < 500) throw err;
      lastErr = err;
    }
  }
  throw lastErr;
}

/** Maps a failure to the status AURA returns: 404/400 passthrough, 429, 504 timeout, else 502. */
export function audiusStatus(err: unknown): 400 | 404 | 429 | 502 | 504 {
  const e = err as { status?: number; name?: string } | null;
  if (e?.status === 404) return 404;
  if (e?.status === 400) return 400;
  if (e?.status === 429) return 429;
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return 504;
  return 502;
}

/** Clamp paging parameters (Audius pages are ≤100). */
export function paging(sp: URLSearchParams, defLimit = 24) {
  const limit = Math.min(50, Math.max(1, Number.parseInt(sp.get("limit") ?? "", 10) || defLimit));
  const offset = Math.min(2000, Math.max(0, Number.parseInt(sp.get("offset") ?? "", 10) || 0));
  return { limit, offset };
}

export const cleanQuery = (q: string | null, max = 80) =>
  (q ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
