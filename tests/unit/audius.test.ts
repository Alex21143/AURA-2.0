import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { isAudiusId, normalizePlaylist, normalizeTrack, normalizeUser, playability, toTrack } from "@/lib/audius/normalize";
import type { AudiusTrack } from "@/lib/audius/types";
import { GET as shelfGET } from "@/app/api/audius/shelf/[id]/route";
import { GET as searchGET } from "@/app/api/audius/search/route";
import { GET as trackGET } from "@/app/api/audius/tracks/[id]/route";
import { GET as streamGET } from "@/app/api/audius/stream/[id]/route";
import { GET as userGET } from "@/app/api/audius/users/[id]/route";
import { GET as playlistGET } from "@/app/api/audius/playlists/[id]/route";
import { SHELVES } from "@/lib/audius/shelves";

/** Audius client, normalisation and route handlers with a mocked upstream (no network). */

const user = { id: "U1", handle: "nova", name: "Nova", is_verified: true, profile_picture: { "480x480": "https://node.audius.co/u.jpg" } };
const raw = (over: Partial<AudiusTrack> = {}): AudiusTrack => ({
  id: "T1abc",
  title: "Rain on Neon",
  duration: 214,
  user,
  artwork: { "480x480": "https://node.audius.co/a480.jpg", "1000x1000": "https://node.audius.co/a1000.jpg" },
  genre: "Lo-Fi",
  mood: "Peaceful",
  release_date: "2024-11-02T00:00:00Z",
  permalink: "/nova/rain-on-neon",
  play_count: 1234,
  is_streamable: true,
  is_delete: false,
  is_available: true,
  is_stream_gated: false,
  access: { stream: true },
  ...over,
});
const req = (path: string) => new NextRequest(new URL(path, "http://localhost"));
const params = <T>(p: T) => ({ params: Promise.resolve(p) });
const ok = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("normalisation (unified track model)", () => {
  it("maps an Audius track to AURA's DTO with real duration, artwork and attribution link", () => {
    const d = normalizeTrack(raw())!;
    expect(d).toMatchObject({ id: "audius:T1abc", providerId: "T1abc", title: "Rain on Neon", artist: "Nova", artistId: "audius-user:U1", duration: 214, year: 2024, playable: true, permalink: "https://audius.co/nova/rain-on-neon" });
    // Artwork is served same-origin by /api/audius/art (keeps the image CSP narrow).
    expect(d.artworkUrl).toBe("/api/audius/art/track/T1abc/480");
    expect(d.artworkLargeUrl).toBe("/api/audius/art/track/T1abc/1000");
  });
  it("produces a unified Track whose source is the full-length Audius stream", () => {
    const t = toTrack(normalizeTrack(raw())!);
    expect(t.source).toEqual({ kind: "audius", id: "T1abc" });
    expect(t.duration).toBe(214);
    expect(t.remote?.provider).toBe("audius");
    expect(t.remote?.unavailable).toBeUndefined();
  });
  it.each([
    [{ is_delete: true }, "deleted"],
    [{ is_stream_gated: true }, "gated"],
    [{ stream_conditions: { usdc_purchase: { price: 100 } } }, "gated"],
    [{ access: { stream: false } }, "gated"],
    [{ is_streamable: false }, "not-streamable"],
    [{ is_available: false }, "unavailable"],
    [{ allowed_api_keys: ["someone-else"] }, "restricted"],
    [{ duration: 0 }, "unavailable"],
  ] as const)("never bypasses access rules: %o → %s", (over, reason) => {
    const p = playability(raw(over as Partial<AudiusTrack>));
    expect(p).toEqual({ playable: false, reason });
    expect(toTrack(normalizeTrack(raw(over as Partial<AudiusTrack>))!).remote?.unavailable).toBe(reason);
  });
  it("allows app-restricted tracks only for the allowed key", () => {
    expect(playability(raw({ allowed_api_keys: ["mykey12345"] }), "mykey12345").playable).toBe(true);
  });
  it("rejects malformed records and unsafe URLs", () => {
    expect(normalizeTrack({ ...raw(), id: "../../x" })).toBeNull();
    expect(normalizeTrack({ ...raw(), user: undefined as never })).toBeNull();
    expect(normalizeTrack(raw({ artwork: { "480x480": "http://insecure/a.jpg" } }))!.artworkUrl).toBeUndefined();
    expect(normalizeTrack(raw({ artwork: null }))!.artworkUrl).toBeUndefined();
    expect(isAudiusId("D7KyD")).toBe(true);
    expect(isAudiusId("a b")).toBe(false);
  });
  it("normalises users and playlists", () => {
    expect(normalizeUser(user)).toMatchObject({ id: "audius-user:U1", name: "Nova", handle: "nova", verified: true, permalink: "https://audius.co/nova" });
    expect(normalizePlaylist({ id: "P1", playlist_name: "Night", user, is_album: true })).toMatchObject({ id: "audius-playlist:P1", title: "Night", isAlbum: true, owner: "Nova" });
  });
});

describe("server client", () => {
  it("identifies the app, never sends a preview flag, and keeps the bearer token server-side (header only)", async () => {
    vi.stubEnv("AUDIUS_API_KEY", "pubkey12345");
    vi.stubEnv("AUDIUS_BEARER_TOKEN", "secret-bearer-token");
    fetchMock.mockImplementation(async () => ok([raw()]));
    await shelfGET(req("/api/audius/shelf/trending"), params({ id: "trending" }));
    const [url, init] = fetchMock.mock.calls[0];
    const u = new URL(String(url));
    expect(u.origin + u.pathname).toBe("https://api.audius.co/v1/tracks/trending");
    expect(u.searchParams.get("app_name")).toBe("AURA");
    expect(u.searchParams.get("api_key")).toBe("pubkey12345");
    expect(u.searchParams.has("preview")).toBe(false);
    expect(String(url)).not.toContain("secret-bearer-token");
    expect((init as RequestInit & { headers: Record<string, string> }).headers.Authorization).toBe("Bearer secret-bearer-token");
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });
  it("works with no environment variables at all", async () => {
    fetchMock.mockImplementation(async () => ok([raw()]));
    const res = await shelfGET(req("/api/audius/shelf/lofi"), params({ id: "lofi" }));
    expect(res.status).toBe(200);
    const u = new URL(String(fetchMock.mock.calls[0][0]));
    expect(u.searchParams.has("api_key")).toBe(false);
    expect(u.searchParams.get("genre")).toBe("Lo-Fi");
  });
  it("retries once on 5xx / 429 and then succeeds", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("", { status: 503 })).mockImplementationOnce(async () => ok([raw()]));
    const res = await shelfGET(req("/api/audius/shelf/trending"), params({ id: "trending" }));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it.each([
    [() => new Response("", { status: 429 }), 429],
    [() => new Response("", { status: 500 }), 502],
    [() => new Response("<html>", { status: 200 }), 502],
  ])("maps persistent upstream failures to AURA statuses (no-store)", async (make, status) => {
    fetchMock.mockImplementation(async () => make());
    const res = await shelfGET(req("/api/audius/shelf/trending"), params({ id: "trending" }));
    expect(res.status).toBe(status);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
  it("maps network failure → 502 and timeout → 504", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect((await shelfGET(req("/api/audius/shelf/trending"), params({ id: "trending" }))).status).toBe(502);
    fetchMock.mockRejectedValue(new DOMException("t", "TimeoutError"));
    expect((await shelfGET(req("/api/audius/shelf/trending"), params({ id: "trending" }))).status).toBe(504);
  });
});

describe("route handlers", () => {
  it("shelf: unknown ids are 400 without an upstream call; pages are clamped; caching is public", async () => {
    expect((await shelfGET(req("/api/audius/shelf/nope"), params({ id: "nope" }))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockImplementation(async () => ok(Array.from({ length: 50 }, (_, i) => raw({ id: `T${i}x` }))));
    const res = await shelfGET(req("/api/audius/shelf/trending?limit=999&offset=-5"), params({ id: "trending" }));
    const u = new URL(String(fetchMock.mock.calls[0][0]));
    expect(u.searchParams.get("limit")).toBe("50");
    expect(u.searchParams.get("offset")).toBe("0");
    const body = await res.json();
    expect(body.hasMore).toBe(true);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=");
  });
  it("every shelf maps to a real Audius query", async () => {
    fetchMock.mockImplementation(async () => ok([]));
    for (const s of SHELVES) {
      fetchMock.mockClear();
      const res = await shelfGET(req(`/api/audius/shelf/${s.id}`), params({ id: s.id }));
      expect(res.status).toBe(200);
      const path = new URL(String(fetchMock.mock.calls[0][0])).pathname;
      expect(["/v1/tracks/trending", "/v1/tracks/trending/underground", "/v1/tracks/search"]).toContain(path);
    }
  });
  it("search: validates query and type, cleans control characters", async () => {
    expect((await searchGET(req("/api/audius/search?q=a"))).status).toBe(400);
    expect((await searchGET(req("/api/audius/search?q=rain&type=wallets"))).status).toBe(400);
    fetchMock.mockImplementation(async () => ok([user]));
    const res = await searchGET(req("/api/audius/search?q=no%00va&type=users"));
    expect(res.status).toBe(200);
    const u = new URL(String(fetchMock.mock.calls[0][0]));
    expect(u.pathname).toBe("/v1/users/search");
    expect(u.searchParams.get("query")).toBe("no va");
    expect((await res.json()).items[0].handle).toBe("nova");
  });
  it("track: invalid ids are 400, missing tracks 404", async () => {
    expect((await trackGET(req("/x"), params({ id: "bad id!" }))).status).toBe(400);
    fetchMock.mockImplementation(async () => new Response("", { status: 404 }));
    expect((await trackGET(req("/x"), params({ id: "Nope1" }))).status).toBe(404);
  });
  it("stream: redirects a public track to Audius' own full-length stream (no proxying, no preview)", async () => {
    fetchMock.mockImplementation(async () => ok(raw()));
    const res = await streamGET(req("/api/audius/stream/T1abc"), params({ id: "T1abc" }));
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://api.audius.co/v1/tracks/T1abc/stream");
    expect(loc.searchParams.has("preview")).toBe(false);
    expect(res.body).toBeNull();
  });
  it.each([{ is_stream_gated: true }, { is_delete: true }, { access: { stream: false } }])("stream: refuses gated/deleted tracks with 403 (%o)", async (over) => {
    fetchMock.mockImplementation(async () => ok(raw(over as Partial<AudiusTrack>)));
    const res = await streamGET(req("/x"), params({ id: "T1abc" }));
    expect(res.status).toBe(403);
    expect(res.headers.get("location")).toBeNull();
  });
  it("artist: profile + tracks; playlist: metadata + tracks", async () => {
    fetchMock.mockImplementation(async (url: string) => (String(url).includes("/tracks") ? ok([raw()]) : ok(user)));
    const a = await (await userGET(req("/api/audius/users/U1"), params({ id: "U1" }))).json();
    expect(a.artist.name).toBe("Nova");
    expect(a.tracks.items[0].id).toBe("audius:T1abc");
    fetchMock.mockImplementation(async (url: string) => (String(url).endsWith("/tracks") || String(url).includes("/tracks?") ? ok([raw()]) : ok([{ id: "P1", playlist_name: "Night", user }])));
    const p = await (await playlistGET(req("/x"), params({ id: "P1" }))).json();
    expect(p.playlist.title).toBe("Night");
    expect(p.tracks).toHaveLength(1);
  });
});
