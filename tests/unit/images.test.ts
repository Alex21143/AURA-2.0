import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { WIKIMEDIA_STEPS, downsizeCommonsThumb, standardWidthFor, verifyPortrait } from "@/lib/wikimedia";
import { sizedImage } from "@/lib/imagery";
import { pickArtist, releaseType, toReleases, type ItunesCollection } from "@/lib/itunes";
import { artCandidates } from "@/lib/audius/art";
import { normalizeUser, normalizePlaylist } from "@/lib/audius/normalize";
import { GET as artGET } from "@/app/api/audius/art/[kind]/[id]/[size]/route";
import { GET as portraitGET } from "@/app/api/artwork/artist/route";
import { GET as discGET } from "@/app/api/artwork/discography/route";
import { GET as collectionsGET } from "@/app/api/audius/users/[id]/collections/route";
import { ARTISTS } from "@/data/artists";
import { WIKIPEDIA_TITLES } from "@/data/artwork";

/** Artist photos, album artwork, fallbacks and discography — 2.0 image audit. */

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const req = (p: string) => new NextRequest(new URL(p, "http://localhost"));
const params = <T>(p: T) => ({ params: Promise.resolve(p) });

describe("Wikimedia thumbnails (root cause: non-standard widths were refused)", () => {
  it("never requests a non-standard width", () => {
    const base = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/SZA_2018.jpg/960px-SZA_2018.jpg";
    for (const px of [40, 80, 120, 160, 200, 300, 600, 1200]) {
      const out = sizedImage(base, px);
      const w = Number(out.match(/\/(\d+)px-/)![1]);
      expect(WIKIMEDIA_STEPS).toContain(w);
    }
  });
  it("only ever downsizes (a thumbnail larger than the original doesn't exist)", () => {
    const small = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/330px-X.jpg";
    expect(downsizeCommonsThumb(small, 600)).toBe(small);
    expect(downsizeCommonsThumb(small, 60)).toContain("/120px-X.jpg"); // 60 css px × 2 (retina) = 120, a standard step
    expect(downsizeCommonsThumb(small, 100)).toContain("/250px-X.jpg");
  });
  it("leaves original-file URLs alone and picks the largest standard width the original can provide", () => {
    const orig = "https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg";
    expect(sizedImage(orig, 300)).toBe(orig);
    expect(standardWidthFor(4000)).toBe(960);
    expect(standardWidthFor(700)).toBe(500);
    expect(standardWidthFor(300)).toBe(250);
    expect(standardWidthFor(100)).toBeNull(); // too small for a useful standard thumbnail → use the original file
    expect(standardWidthFor(200)).toBeNull();
  });
});

describe("portrait identity checks (no wrong person, no logos)", () => {
  const meta = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  it("accepts a photo whose metadata names the artist (incl. aliases and punctuation)", () => {
    expect(verifyPortrait({ artistName: "SZA", fileName: "SZA 2018.jpg", mime: "image/jpeg" }).ok).toBe(true);
    expect(verifyPortrait({ artistName: "Ben&Ben", fileName: "Ben&Ben at Wish 107.5.jpg", mime: "image/jpeg" }).ok).toBe(true);
    expect(verifyPortrait({ artistName: "will.i.am", fileName: "Will.i.am 2012.jpg", mime: "image/jpeg" }).ok).toBe(true);
    expect(verifyPortrait({ artistName: "Usher", aliases: ["Usher Raymond"], fileName: "Usher Raymond IV 2014.jpg", mime: "image/jpeg" }).ok).toBe(true);
    expect(verifyPortrait({ artistName: "Jhené Aiko", fileName: "Jhene Aiko 2014.jpg", mime: "image/jpeg" }).ok).toBe(true);
    expect(verifyPortrait({ artistName: "LANY", fileName: "Band live 2019.jpg", mime: "image/jpeg", extmetadata: meta({ Categories: "LANY (band)|Concerts in 2019" }) }).ok).toBe(true);
  });
  it("rejects another person, logos, signatures, covers and vector files", () => {
    expect(verifyPortrait({ artistName: "Giveon", fileName: "Concert crowd 2021.jpg", mime: "image/jpeg" })).toMatchObject({ ok: false });
    expect(verifyPortrait({ artistName: "Coldplay", fileName: "Coldplay logo.png", mime: "image/png" })).toMatchObject({ ok: false });
    expect(verifyPortrait({ artistName: "Adele", fileName: "Adele signature.png", mime: "image/png" })).toMatchObject({ ok: false });
    expect(verifyPortrait({ artistName: "Train", fileName: "Train album cover.jpg", mime: "image/jpeg" })).toMatchObject({ ok: false });
    expect(verifyPortrait({ artistName: "The 1975", fileName: "The 1975.svg", mime: "image/svg+xml" })).toMatchObject({ ok: false });
  });
  it("every real catalog artist is mapped to their own Wikipedia article (disambiguated where needed)", () => {
    const real = ARTISTS.filter((a) => a.id !== "aura-studio");
    expect(real.length).toBe(52);
    for (const a of real) expect(WIKIPEDIA_TITLES[a.id], a.id).toBeTruthy();
    expect(WIKIPEDIA_TITLES.usher).toBe("Usher (musician)");
    expect(WIKIPEDIA_TITLES.train).toBe("Train (band)");
  });
});

describe("/api/artwork/artist", () => {
  const wiki = (file: string, info: Record<string, unknown>) => {
    fetchMock.mockImplementation(async (url: URL | string) => {
      const u = new URL(String(url));
      if (u.hostname === "en.wikipedia.org") return json({ query: { pages: [{ title: "x", pageimage: file }] } });
      const iiprop = u.searchParams.get("iiprop");
      if (iiprop?.includes("size")) return json({ query: { pages: [{ imageinfo: [info] }] } });
      const w = u.searchParams.get("iiurlwidth");
      return json({ query: { pages: [{ imageinfo: [{ ...info, url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${file}`, thumburl: w ? `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${file}/${w}px-${file}` : undefined, descriptionurl: `https://commons.wikimedia.org/wiki/File:${file}` }] }] } });
    });
  };
  const free = { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "<a>Jane Photographer</a>" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" } };
  it("returns a verified photo at a standard width, with attribution", async () => {
    wiki("SZA 2018.jpg", { width: 2400, mime: "image/jpeg", extmetadata: free });
    const body = await (await portraitGET(req("/api/artwork/artist?artist=sza"))).json();
    expect(body.artistPortraitUrl).toMatch(/\/960px-SZA 2018\.jpg$/);
    expect(body.attribution).toBe("Photo: Jane Photographer · CC BY-SA 4.0");
    const widthAsked = fetchMock.mock.calls.map((c) => new URL(String(c[0])).searchParams.get("iiurlwidth")).filter(Boolean);
    for (const w of widthAsked) expect(WIKIMEDIA_STEPS).toContain(Number(w));
  });
  it("falls back (found:false) when the lead image doesn't depict the artist", async () => {
    wiki("Grammy stage 2020.jpg", { width: 2400, mime: "image/jpeg", extmetadata: free });
    expect(await (await portraitGET(req("/api/artwork/artist?artist=sza"))).json()).toEqual({ found: false });
  });
  it("uses the original file when it's smaller than every standard step", async () => {
    wiki("SZA small.jpg", { width: 200, mime: "image/jpeg", extmetadata: free });
    const body = await (await portraitGET(req("/api/artwork/artist?artist=sza"))).json();
    expect(body.artistPortraitUrl).toBe("https://upload.wikimedia.org/wikipedia/commons/a/ab/SZA small.jpg");
  });
  it("rejects non-free licences", async () => {
    wiki("SZA 2018.jpg", { width: 2400, mime: "image/jpeg", extmetadata: { ...free, LicenseShortName: { value: "Fair use" } } });
    expect(await (await portraitGET(req("/api/artwork/artist?artist=sza"))).json()).toEqual({ found: false });
  });
});

describe("Apple discography (exact artist, real releases only)", () => {
  it("picks only an exact artist-name match", () => {
    const r = [
      { wrapperType: "artist", artistName: "Trains", artistId: 1 },
      { wrapperType: "artist", artistName: "Train", artistId: 2 },
    ];
    expect(pickArtist(r, "Train")?.artistId).toBe(2);
    expect(pickArtist(r, "Trainwreck")).toBeUndefined();
    expect(pickArtist([{ wrapperType: "artist", artistName: "Jhené Aiko", artistId: 3 }], "Jhene Aiko")?.artistId).toBe(3);
  });
  it("classifies albums, EPs, singles and compilations and drops other artists' collections", () => {
    const c = (o: Partial<ItunesCollection>): ItunesCollection => ({ wrapperType: "collection", artistId: 9, collectionId: Math.floor(Math.random() * 1e9), artworkUrl100: "https://is1-ssl.mzstatic.com/a/100x100bb.jpg", releaseDate: "2019-05-01T07:00:00Z", ...o });
    expect(releaseType(c({ collectionName: "Pagsamo - Single" }))).toBe("single");
    expect(releaseType(c({ collectionName: "Lost - EP" }))).toBe("ep");
    expect(releaseType(c({ collectionName: "Hits", collectionType: "Compilation" }))).toBe("compilation");
    const rel = toReleases(
      [
        c({ collectionName: "Malibu Nights", releaseDate: "2018-10-05T07:00:00Z" }),
        c({ collectionName: "Malibu Nights", collectionExplicitness: "cleaned" }), // twin edition
        c({ collectionName: "Someone Else's", artistId: 77 }),
        c({ collectionName: "Karaoke Hits" }),
        c({ collectionName: "ilysb - Single", releaseDate: "2015-01-01T00:00:00Z" }),
      ],
      9,
    );
    expect(rel.map((r) => [r.title, r.type, r.year])).toEqual([
      ["Malibu Nights", "album", 2018],
      ["ilysb", "single", 2015],
    ]);
    expect(rel[0].artworkUrl).toContain("600x600bb");
  });
  it("route: unknown artist / no exact match → empty, never invented", async () => {
    fetchMock.mockImplementation(async () => json({ results: [{ wrapperType: "artist", artistName: "LANY Tribute Band", artistId: 5 }] }));
    expect(await (await discGET(req("/api/artwork/discography?artist=lany"))).json()).toEqual({ releases: [], matched: false });
    expect(await (await discGET(req("/api/artwork/discography?artist=nobody"))).json()).toEqual({ releases: [], matched: false });
  });
  it("route: links releases that are in AURA's catalog to the playable album", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("/lookup")
        ? json({ results: [{ wrapperType: "artist", artistId: 5 }, { wrapperType: "collection", artistId: 5, collectionId: 11, collectionName: "Malibu Nights", artworkUrl100: "https://is1-ssl.mzstatic.com/x/100x100bb.jpg", releaseDate: "2018-10-05T07:00:00Z" }] })
        : json({ results: [{ wrapperType: "artist", artistName: "LANY", artistId: 5 }] }),
    );
    const body = await (await discGET(req("/api/artwork/discography?artist=lany"))).json();
    expect(body.matched).toBe(true);
    expect(body.releases[0]).toMatchObject({ title: "Malibu Nights", type: "album", year: 2018, catalogAlbumId: "lany-malibu-nights" });
  });
});

describe("Audius artwork (same-origin, metadata-only, mirrors)", () => {
  it("normalises artist pictures and playlist artwork to the same-origin route", () => {
    expect(normalizeUser({ id: "U1", handle: "a", name: "A", profile_picture: { "480x480": "https://n.example/p.jpg" } })!.pictureUrl).toBe("/api/audius/art/user/U1/480");
    expect(normalizeUser({ id: "U2", handle: "b", name: "B", profile_picture: null })!.pictureUrl).toBeUndefined();
    expect(normalizePlaylist({ id: "P1", playlist_name: "x", user: { id: "U1", handle: "a", name: "A" }, artwork: { "480x480": "https://n.example/c.jpg" } })!.artworkUrl).toBe("/api/audius/art/playlist/P1/480");
  });
  it("builds mirror candidates from metadata only (https)", () => {
    const c = artCandidates({ "480x480": "https://node1.example/content/Qm/480x480.jpg", mirrors: ["https://node2.example", "http://insecure.example", "not a url"] }, "480");
    expect(c).toEqual(["https://node1.example/content/Qm/480x480.jpg", "https://node2.example/content/Qm/480x480.jpg"]);
    expect(artCandidates(null, "480")).toEqual([]);
  });
  it("validates input: bad kind/id/size → 400, no upstream calls", async () => {
    for (const p of [{ kind: "wallet", id: "T1", size: "480" }, { kind: "track", id: "../x", size: "480" }, { kind: "track", id: "T1", size: "9999" }]) {
      expect((await artGET(req("/x"), params(p))).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("serves the image bytes, falling back to a mirror; rejects non-images", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const u = String(url);
      if (u.includes("api.audius.co")) return json({ data: { id: "T1", title: "x", duration: 1, user: { id: "U1", handle: "a", name: "A" }, artwork: { "480x480": "https://node1.example/c/480x480.jpg", mirrors: ["https://node2.example"] } } });
      if (u.includes("node1")) return new Response("<html>", { status: 200, headers: { "Content-Type": "text/html" } });
      return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200, headers: { "Content-Type": "image/jpeg", "Content-Length": "3" } });
    });
    const res = await artGET(req("/x"), params({ kind: "track", id: "T1", size: "480" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("s-maxage=604800");
  });
  it("404 when the item has no artwork (the UI shows its placeholder)", async () => {
    fetchMock.mockImplementation(async () => json({ data: { id: "T1", title: "x", duration: 1, user: { id: "U1", handle: "a", name: "A" }, artwork: null } }));
    expect((await artGET(req("/x"), params({ kind: "track", id: "T1", size: "480" }))).status).toBe(404);
  });
  it("artist collections: albums vs playlists, own collections only", async () => {
    const u = { id: "U1", handle: "a", name: "A" };
    fetchMock.mockImplementation(async () => json({ data: [{ id: "P1", playlist_name: "LP", is_album: true, user: u }, { id: "P2", playlist_name: "Mix", is_album: false, user: u }, { id: "P3", playlist_name: "Reposted", is_album: true, user: { id: "U9", handle: "z", name: "Z" } }] }));
    const body = await (await collectionsGET(req("/x"), params({ id: "U1" }))).json();
    expect(body.albums.map((p: { title: string }) => p.title)).toEqual(["LP"]);
    expect(body.playlists.map((p: { title: string }) => p.title)).toEqual(["Mix"]);
  });
});
