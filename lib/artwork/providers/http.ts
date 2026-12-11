/** Small HTTP helpers for discovery providers. `fetch` is injected so tests can run offline. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export const USER_AGENT = "AURA/2.0 artwork-discovery (https://github.com/; set AURA_CONTACT for MusicBrainz)";

export class ProviderError extends Error {
  constructor(
    public provider: string,
    message: string,
    public status?: number,
  ) {
    super(`${provider}: ${message}`);
  }
}

export async function getJson<T>(provider: string, f: Fetch, url: string, headers: Record<string, string> = {}): Promise<T | null> {
  let res: Response;
  try {
    res = await f(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    throw new ProviderError(provider, `unreachable (${(e as Error).message})`);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new ProviderError(provider, `HTTP ${res.status}`, res.status);
  try {
    return (await res.json()) as T;
  } catch {
    throw new ProviderError(provider, "response was not JSON", res.status);
  }
}

export interface ProviderContext {
  fetch: Fetch;
  userAgent?: string;
  /** Pause between calls to a rate-limited API (MusicBrainz: 1 request/second). */
  sleep?: (ms: number) => Promise<void>;
  braveKey?: string;
}
