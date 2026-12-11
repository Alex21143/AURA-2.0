import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as previewGET } from "@/app/api/preview/route";
import { GET as albumsGET } from "@/app/api/artwork/albums/route";
import { GET as artistGET } from "@/app/api/artwork/artist/route";
import { itunesCountry } from "@/lib/itunes";

/**
 * Route handlers with a mocked upstream `fetch`. These verify AURA's own error handling,
 * input validation and caching headers; they do NOT exercise the live Apple/Wikimedia APIs
 * (that is tests/e2e/live.spec.ts, run separately with LIVE_APPLE=1).
 */
const req = (path: string) => new NextRequest(new URL(path, "http://localhost"));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const heroSong = {
  trackName: "Hero",
  artistName: "Mariah Carey",
  collectionName: "Music Box",
  previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
  artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg",
  trackViewUrl: "https://music.apple.com/x",
  trackTimeMillis: 259000,
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("ITUNES_COUNTRY", () => {
  it("defaults to US when unset or invalid", () => {
    expect(itunesCountry(undefined)).toBe("US");
    expect(itunesCountry("")).toBe("US");
    expect(itunesCountry("PHL")).toBe("US");
    expect(itunesCountry("p1")).toBe("US");
  });
  it("accepts PH (any case, trimmed)", () => {
    expect(itunesCountry("PH")).toBe("PH");
    expect(itunesCountry(" ph ")).toBe("PH");
  });
  it("is sent to the iTunes Search API", async () => {
    vi.stubEnv("ITUNES_COUNTRY", "PH");
    fetchMock.mockResolvedValue(json({ results: [heroSong] }));
    await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"));
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.hostname).toBe("itunes.apple.com");
    expect(url.searchParams.get("country")).toBe("PH");
  });
  it("falls back to US when the variable is missing", async () => {
    vi.stubEnv("ITUNES_COUNTRY", "");
    fetchMock.mockResolvedValue(json({ results: [] }));
    await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"));
    expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.get("country")).toBe("US");
  });
});

describe("/api/preview", () => {
  it("rejects missing title/artist with 400 and never calls upstream", async () => {
    for (const q of ["", "?title=Hero", "?artist=Mariah", "?title=%20&artist=%20"]) {
      const res = await previewGET(req(`/api/preview${q}`));
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("strips control characters and caps input length", async () => {
    fetchMock.mockResolvedValue(json({ results: [] }));
    await previewGET(req(`/api/preview?title=He%00ro&artist=${"x".repeat(500)}`));
    const term = new URL(String(fetchMock.mock.calls[0][0])).searchParams.get("term")!;
    expect(term).not.toContain("\u0000");
    expect(term.length).toBeLessThanOrEqual(160 + 1 + 160);
  });
  it("returns the matched preview with long-lived CDN caching", async () => {
    fetchMock.mockResolvedValue(json({ results: [heroSong] }));
    const res = await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey&album=Music%20Box"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.previewUrl).toBe(heroSong.previewUrl);
    expect(body.artworkUrl).toContain("mzstatic.com");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=604800");
  });
  it("reports 'no preview' as 200 + previewUrl null (not an error)", async () => {
    fetchMock.mockResolvedValue(json({ results: [] }));
    const res = await previewGET(req("/api/preview?title=Nope&artist=Nobody"));
    expect(res.status).toBe(200);
    expect((await res.json()).previewUrl).toBeNull();
  });
  it("passes through 429 and never caches failures", async () => {
    fetchMock.mockResolvedValue(json({}, 429));
    const res = await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"));
    expect(res.status).toBe(429);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
  it("maps upstream 500 to 502", async () => {
    fetchMock.mockResolvedValue(json({}, 500));
    expect((await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"))).status).toBe(502);
  });
  it("maps a network failure to 502", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const res = await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"));
    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
  it("maps a timeout to 504", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    expect((await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"))).status).toBe(504);
  });
  it("survives a malformed upstream body", async () => {
    fetchMock.mockResolvedValue(new Response("<html>oops</html>", { status: 200 }));
    expect((await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"))).status).toBe(502);
    fetchMock.mockResolvedValue(json({ results: "nope" }));
    const res = await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"));
    expect(res.status).toBe(200);
    expect((await res.json()).previewUrl).toBeNull();
  });
  it("uses an abort timeout on the upstream request", async () => {
    fetchMock.mockResolvedValue(json({ results: [] }));
    await previewGET(req("/api/preview?title=Hero&artist=Mariah%20Carey"));
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});

describe("/api/artwork/albums", () => {
  it("answers unknown or AURA Studio artists without calling upstream", async () => {
    for (const a of ["", "not-an-artist", "aura-studio", "../../etc/passwd"]) {
      const res = await albumsGET(req(`/api/artwork/albums?artist=${encodeURIComponent(a)}`));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ albums: {} });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("returns null for albums Apple doesn't have, and limits targeted lookups", async () => {
    fetchMock.mockImplementation(async () => json({ results: [] }));
    const res = await albumsGET(req("/api/artwork/albums?artist=mariah-carey"));
    expect(res.status).toBe(200);
    const { albums } = await res.json();
    expect(Object.values(albums).every((v) => v === null)).toBe(true);
    // 1 exact-artist search (+1 discography lookup when matched, else 1 name search) + ≤6 targeted lookups.
    // (Was ≤3 targeted before the 2.0 image audit raised it so fewer covers go missing.)
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(8);
  });
  it("maps upstream failures to 429/502/504 with no-store", async () => {
    for (const [mock, expected] of [
      [() => fetchMock.mockResolvedValue(json({}, 429)), 429],
      [() => fetchMock.mockResolvedValue(json({}, 503)), 502],
      [() => fetchMock.mockRejectedValue(new TypeError("fetch failed")), 502],
      [() => fetchMock.mockRejectedValue(new DOMException("t", "TimeoutError")), 504],
    ] as const) {
      fetchMock.mockReset();
      mock();
      const res = await albumsGET(req("/api/artwork/albums?artist=mariah-carey"));
      expect(res.status).toBe(expected);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });
});

describe("/api/artwork/artist", () => {
  it("answers unknown artists with found:false and no upstream call", async () => {
    const res = await artistGET(req("/api/artwork/artist?artist=nobody"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ found: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects portraits without a free licence", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ query: { pages: [{ pageimage: "Photo.jpg" }] } }))
      .mockResolvedValueOnce(
        json({ query: { pages: [{ imageinfo: [{ thumburl: "https://upload.wikimedia.org/x.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Photo.jpg", extmetadata: { LicenseShortName: { value: "All rights reserved" } } }] }] } }),
      );
    const res = await artistGET(req("/api/artwork/artist?artist=mariah-carey"));
    expect(res.status).toBe(200);
    expect((await res.json()).found).toBe(false);
  });
  it("sends an identifying User-Agent to Wikimedia", async () => {
    fetchMock.mockResolvedValue(json({ query: { pages: [{}] } }));
    await artistGET(req("/api/artwork/artist?artist=mariah-carey"));
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(headers["User-Agent"]).toMatch(/^AURA-music-app\//);
  });
  it("maps upstream failures to 429/502/504 with no-store", async () => {
    for (const [mock, expected] of [
      [() => fetchMock.mockResolvedValue(json({}, 429)), 429],
      [() => fetchMock.mockResolvedValue(json({}, 500)), 502],
      [() => fetchMock.mockRejectedValue(new TypeError("fetch failed")), 502],
      [() => fetchMock.mockRejectedValue(new DOMException("t", "TimeoutError")), 504],
    ] as const) {
      fetchMock.mockReset();
      mock();
      const res = await artistGET(req("/api/artwork/artist?artist=mariah-carey"));
      expect(res.status).toBe(expected);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });
});
