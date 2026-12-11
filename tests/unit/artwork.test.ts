import { describe, expect, it } from "vitest";
import { approvedArtwork, validateApproval } from "@/lib/artwork/approvals";
import { parseRuntimeProviders } from "@/lib/artwork/config";
import { approvalToRecord, resolveArtwork, resolveStatic } from "@/lib/artwork/resolver";
import type { ArtworkApproval } from "@/lib/artwork/types";
import { discoverAlbum, discoverArtist } from "@/lib/artwork/providers";
import { musicbrainzAlbumCandidates, searchTitle } from "@/lib/artwork/providers/musicbrainz";
import { wikimediaArtistCandidates } from "@/lib/artwork/providers/wikimedia";
import { openverseArtistCandidates } from "@/lib/artwork/providers/openverse";
import { braveAlbumCandidates } from "@/lib/artwork/providers/brave";
import type { Fetch } from "@/lib/artwork/providers/http";
import { renderReviewPage } from "../../scripts/artwork-review-page";
import type { ArtworkRecord } from "@/data/artwork";

// ── helpers ─────────────────────────────────────────────────────────────────────────────
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** A fake fetch: the first route whose pattern matches the URL answers. */
function fakeFetch(routes: Array<[RegExp, () => Response | Promise<Response>]>): Fetch & { calls: string[] } {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const r = routes.find(([re]) => re.test(decodeURIComponent(url)));
    if (!r) throw new TypeError("fetch failed");
    return r[1]();
  }) as Fetch & { calls: string[] };
  f.calls = calls;
  return f;
}
const rg = (id: string, title: string, artist: string, primary = "Album", secondary: string[] = []) => ({ id, title, "primary-type": primary, "secondary-types": secondary, "first-release-date": "2008-11-11", "artist-credit": [{ name: artist }] });
const caa = (id: string) => ({ images: [{ front: true, image: `https://coverartarchive.org/release/${id}/1.jpg`, thumbnails: { "500": `https://coverartarchive.org/release/${id}/1-500.jpg`, "1200": `https://coverartarchive.org/release/${id}/1-1200.jpg` } }] });

const approval = (over: Partial<ArtworkApproval> = {}): ArtworkApproval => ({
  kind: "album",
  id: "taylor-swift-fearless",
  status: "approved",
  storage: "local",
  imageUrl: "/images/albums/taylor-swift-fearless.jpg",
  sourcePage: "https://musicbrainz.org/release-group/abc",
  provider: "musicbrainz",
  license: "Permission from the label",
  width: 1200,
  height: 1200,
  retrievedAt: "2026-12-08T00:00:00Z",
  match: { kind: "exact", visuallyConfirmed: true },
  ...over,
});

// ── approval records ────────────────────────────────────────────────────────────────────
describe("approval records", () => {
  const ctx = { albumIds: new Set(["taylor-swift-fearless"]), artistIds: new Set(["mariah-carey"]) };
  it("accepts a complete, reviewed local record", () => {
    expect(validateApproval(approval(), ctx)).toEqual([]);
  });
  it("rejects image-search sources, thumbnails and unknown catalog ids", () => {
    expect(validateApproval(approval({ sourcePage: "https://www.google.com/imgres?imgurl=x" }), ctx).join()).toMatch(/image-search/);
    expect(validateApproval(approval({ originalImageUrl: "https://encrypted-tbn0.gstatic.com/images?q=1" }), ctx).join()).toMatch(/thumbnail/);
    expect(validateApproval(approval({ id: "not-an-album", imageUrl: "/images/albums/not-an-album.jpg" }), ctx).join()).toMatch(/not a catalog album/);
  });
  it("rejects invalid dimensions", () => {
    expect(validateApproval(approval({ width: 199, height: 261 }), ctx).join()).toMatch(/too small/);
    expect(validateApproval(approval({ width: 0, height: 0 }), ctx).join()).toMatch(/dimensions not recorded/);
  });
  it("keeps remote images on CSP-allowed hosts and local files on the naming convention", () => {
    expect(validateApproval(approval({ storage: "remote", imageUrl: "https://example.com/cover.jpg" }), ctx).join()).toMatch(/CSP/);
    expect(validateApproval(approval({ storage: "remote", imageUrl: "https://upload.wikimedia.org/wikipedia/commons/a/ab/x.jpg" }), ctx)).toEqual([]);
    expect(validateApproval(approval({ imageUrl: "/images/albums/Fearless Cover.jpg" }), ctx).join()).toMatch(/local file must be/);
  });
  it("never treats an unlicensed or unconfirmed record as approved", () => {
    expect(validateApproval(approval({ license: undefined, permission: undefined }), ctx).join()).toMatch(/licence or recorded permission/);
    expect(validateApproval(approval({ match: { kind: "edition", visuallyConfirmed: false } }), ctx).join()).toMatch(/without visual confirmation/);
    expect(validateApproval(approval({ kind: "artist", id: "mariah-carey", imageUrl: "/images/artists/mariah-carey.jpg", match: { kind: "artist", visuallyConfirmed: false } }), ctx).join()).toMatch(/artist photo approved without visual confirmation/);
  });
  it("only returns approved, valid records", () => {
    const records = {
      "album:taylor-swift-fearless": approval(),
      "album:pending": approval({ id: "pending", imageUrl: "/images/albums/pending.jpg", status: "pending-review" }),
      "album:rejected": approval({ id: "rejected", imageUrl: "/images/albums/rejected.jpg", status: "rejected" }),
      "album:bad": approval({ id: "bad", imageUrl: "/images/albums/bad.jpg", width: 100, height: 100 }),
    };
    expect(approvedArtwork("album", "taylor-swift-fearless", records)?.id).toBe("taylor-swift-fearless");
    expect(approvedArtwork("album", "pending", records)).toBeUndefined();
    expect(approvedArtwork("album", "rejected", records)).toBeUndefined();
    expect(approvedArtwork("album", "bad", records)).toBeUndefined();
    expect(approvedArtwork("artist", "taylor-swift-fearless", records)).toBeUndefined();
  });
  it("credits only what is recorded", () => {
    expect(approvalToRecord(approval({ creator: undefined, license: "CC BY 4.0" })).attribution).toBe("Artwork · CC BY 4.0");
    expect(approvalToRecord(approval({ kind: "artist", id: "x", creator: "Jane Doe", license: undefined, permission: "email" })).attribution).toBe("Photo: Jane Doe");
  });
});

// ── resolver ────────────────────────────────────────────────────────────────────────────
describe("artwork resolver", () => {
  const override: ArtworkRecord = { albumId: "a", albumArtworkUrl: "/override.jpg", source: "override", attribution: "x", fallbackArtwork: "generated" };
  const bundled: ArtworkRecord = { albumId: "a", albumArtworkUrl: "/bundled.jpg", source: "apple-music", attribution: "x", fallbackArtwork: "generated" };
  const runtimeHit: ArtworkRecord = { albumId: "a", albumArtworkUrl: "https://is1-ssl.mzstatic.com/a.jpg", source: "apple-music", attribution: "x", fallbackArtwork: "generated" };
  const approved = approval({ id: "a", imageUrl: "/images/albums/a.jpg" });

  it("prefers override, then approved, then bundled, then runtime", () => {
    const all = { override: () => override, approved: () => approved, bundled: () => bundled };
    expect(resolveStatic("album", "a", all)?.tier).toBe("override");
    expect(resolveStatic("album", "a", { ...all, override: () => undefined })?.tier).toBe("approved");
    expect(resolveStatic("album", "a", { approved: () => undefined, bundled: () => bundled })?.tier).toBe("bundled");
    expect(resolveArtwork("album", "a", { approved: () => undefined }, { enabled: true, cached: runtimeHit })).toMatchObject({ tier: "runtime" });
  });
  it("shows approved images even when every runtime provider is disabled", () => {
    expect(resolveArtwork("album", "a", { approved: () => approved }, { enabled: false, cached: undefined })?.record?.albumArtworkUrl).toBe("/images/albums/a.jpg");
  });
  it("falls back cleanly: disabled runtime, failed lookups and pending lookups", () => {
    const none = { approved: () => undefined };
    expect(resolveArtwork("album", "a", none, { enabled: false, cached: runtimeHit })).toEqual({ record: null, tier: "fallback" });
    expect(resolveArtwork("album", "a", none, { enabled: true, cached: null })).toEqual({ record: null, tier: "fallback" });
    expect(resolveArtwork("album", "a", none, { enabled: true, cached: undefined })).toBeUndefined();
  });
  it("never displays pending records (default approved source)", () => {
    // The shipped approvals file holds no approved records: everything resolves to runtime/fallback.
    expect(resolveStatic("album", "taylor-swift-fearless", {})).toBeNull();
  });
  it("parses the runtime provider setting", () => {
    expect([...parseRuntimeProviders(undefined)]).toEqual(["apple", "wikimedia"]);
    expect([...parseRuntimeProviders("wikimedia")]).toEqual(["wikimedia"]);
    expect([...parseRuntimeProviders("none")]).toEqual([]);
    expect([...parseRuntimeProviders(" Apple , bogus ")]).toEqual(["apple"]);
  });
});

// ── album discovery: MusicBrainz + Cover Art Archive ────────────────────────────────────
describe("MusicBrainz album discovery", () => {
  it("searches the title as MusicBrainz stores it", () => {
    expect(searchTitle("÷ (Divide)")).toBe("÷");
    expect(searchTitle("Pagsamo - Single")).toBe("Pagsamo");
    expect(searchTitle("Boomerang (Original Soundtrack)")).toBe("Boomerang");
  });
  it("finds the original Fearless and rejects the re-recording", async () => {
    const f = fakeFetch([
      [/musicbrainz\.org\/ws\/2\/release-group/, () => json({ "release-groups": [rg("tv", "Fearless (Taylor's Version)", "Taylor Swift"), rg("orig", "Fearless", "Taylor Swift")] })],
      [/coverartarchive\.org\/release-group\/orig/, () => json(caa("orig"))],
    ]);
    const c = await musicbrainzAlbumCandidates({ artist: "Taylor Swift", title: "Fearless" }, { fetch: f });
    const tv = c.find((x) => x.sourcePage.endsWith("/tv"))!;
    const orig = c.find((x) => x.sourcePage.endsWith("/orig"))!;
    expect(tv.verdict).toBe("rejected");
    expect(orig).toMatchObject({ verdict: "likely", matchKind: "exact", imageUrl: "https://coverartarchive.org/release/orig/1-1200.jpg" });
    expect(orig.license).toBeUndefined(); // copyright unknown: never invented
    expect(f.calls.some((u) => u.includes("release-group/tv") && u.includes("coverartarchive"))).toBe(false); // no lookup for rejected
  });
  it("never matches ÷ to x (Deluxe Edition), and flags editions for a visual check", async () => {
    const f = fakeFetch([
      [/musicbrainz\.org/, () => json({ "release-groups": [rg("x", "x (Deluxe Edition)", "Ed Sheeran"), rg("dd", "÷ (Deluxe)", "Ed Sheeran")] })],
      [/coverartarchive\.org\/release-group\/dd/, () => json(caa("dd"))],
    ]);
    const c = await musicbrainzAlbumCandidates({ artist: "Ed Sheeran", title: "÷ (Divide)" }, { fetch: f });
    expect(c.find((x) => x.sourcePage.endsWith("/x"))!.verdict).toBe("rejected");
    expect(c.find((x) => x.sourcePage.endsWith("/dd"))).toMatchObject({ verdict: "needs-visual-check", matchKind: "edition" });
  });
  it("treats a Various Artists soundtrack as needing visual confirmation, and rejects live releases", async () => {
    const f = fakeFetch([
      [/musicbrainz\.org/, () => json({ "release-groups": [rg("bo", "Boomerang", "Various Artists", "Album", ["Soundtrack"]), rg("lv", "Boomerang", "Various Artists", "Album", ["Soundtrack", "Live"])] })],
      [/coverartarchive\.org\/release-group\/bo/, () => json(caa("bo"))],
    ]);
    const c = await musicbrainzAlbumCandidates({ artist: "Boyz II Men", title: "Boomerang (Original Soundtrack)" }, { fetch: f });
    expect(c.find((x) => x.sourcePage.endsWith("/bo"))).toMatchObject({ verdict: "needs-visual-check", matchKind: "soundtrack" });
    expect(c.find((x) => x.sourcePage.endsWith("/lv"))!.verdict).toBe("rejected");
    expect(decodeURIComponent(f.calls[0])).toContain("secondarytype:soundtrack");
  });
  it("reports a release with no front cover instead of guessing", async () => {
    const f = fakeFetch([
      [/musicbrainz\.org/, () => json({ "release-groups": [rg("nc", "juan karlos", "juan karlos")] })],
      [/coverartarchive\.org/, () => json({}, 404)],
    ]);
    const [c] = await musicbrainzAlbumCandidates({ artist: "Juan Karlos", title: "juan karlos" }, { fetch: f });
    expect(c).toMatchObject({ verdict: "rejected", imageUrl: "" });
    expect(c.reasons.join()).toMatch(/no front cover/);
  });
});

// ── artist discovery ────────────────────────────────────────────────────────────────────
describe("artist photo discovery", () => {
  const page = (title: string, license: string, w = 2000, h = 2600, extra: Record<string, string> = {}) => ({
    title: `File:${title}`,
    imageinfo: [{ url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${title}`, thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${title}/960px-${title}`, width: w, height: h, thumbwidth: 960, thumbheight: Math.round((960 * h) / w), mime: "image/jpeg", descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}`, extmetadata: { LicenseShortName: { value: license }, Artist: { value: "<a>Jane Doe</a>" }, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, { value: v }])) } }],
  });
  it("offers only freely licensed photos that name the artist, and never approves them", async () => {
    const f = fakeFetch([
      [/commons\.wikimedia\.org\/w\/api\.php/, () =>
        json({ query: { pages: [page("Mariah_Carey_2019.jpg", "CC BY-SA 4.0"), page("Mariah_Carey_logo.png", "CC0"), page("Mariah_Carey_tiny.jpg", "CC BY 2.0", 199, 261), page("Someone_Else.jpg", "CC BY 2.0"), page("Mariah_Carey_press.jpg", "All rights reserved")] } })],
    ]);
    const c = await wikimediaArtistCandidates({ name: "Mariah Carey" }, { fetch: f });
    const by = (n: string) => c.find((x) => x.title === n)!;
    expect(by("Mariah_Carey_2019.jpg")).toMatchObject({ verdict: "needs-visual-check", license: "CC BY-SA 4.0", creator: "Jane Doe", matchKind: "artist" });
    expect(by("Mariah_Carey_logo.png").verdict).toBe("rejected");
    expect(by("Mariah_Carey_tiny.jpg").verdict).toBe("rejected");
    expect(by("Someone_Else.jpg").verdict).toBe("rejected");
    expect(by("Mariah_Carey_press.jpg").reasons.join()).toMatch(/licence not free/);
    expect(c.some((x) => x.verdict === "likely")).toBe(false);
  });
  it("rejects logos named with Commons underscores (regression)", async () => {
    const { verifyPortrait } = await import("@/lib/wikimedia");
    expect(verifyPortrait({ artistName: "Mariah Carey", fileName: "Mariah_Carey_logo.png", mime: "image/png" }).ok).toBe(false);
    expect(verifyPortrait({ artistName: "Mariah Carey", fileName: "Mariah_Carey_2019.jpg", mime: "image/jpeg" }).ok).toBe(true);
  });
  it("Openverse results keep their licence metadata and need a visual check", async () => {
    const f = fakeFetch([[/api\.openverse\.org/, () => json({ results: [{ title: "The Script live in Dublin", url: "https://live.staticflickr.com/1/the-script.jpg", foreign_landing_url: "https://www.flickr.com/photos/x/1", creator: "Sam", license: "by-sa", license_version: "2.0", license_url: "https://creativecommons.org/licenses/by-sa/2.0/", width: 1600, height: 1067 }] })]]);
    const [c] = await openverseArtistCandidates({ name: "The Script" }, { fetch: f });
    expect(c).toMatchObject({ verdict: "needs-visual-check", license: "CC BY-SA 2.0", sourcePage: "https://www.flickr.com/photos/x/1" });
  });
});

// ── web search (Brave) and provider failures ────────────────────────────────────────────
describe("web image search and failures", () => {
  it("Brave results never carry permission and reject other editions", async () => {
    const f = fakeFetch([[/api\.search\.brave\.com/, () => json({ results: [
      { title: "Taylor Swift - Fearless (Taylor's Version) album cover", url: "https://example.com/tv", properties: { url: "https://example.com/tv.jpg", width: 1000, height: 1000 } },
      { title: "Taylor Swift – Fearless original album cover", url: "https://example.com/orig", properties: { url: "https://example.com/orig.jpg", width: 1400, height: 1400 } },
    ] })]]);
    const c = await braveAlbumCandidates({ artist: "Taylor Swift", title: "Fearless" }, { fetch: f, braveKey: "k" });
    expect(c[0].verdict).toBe("rejected");
    expect(c[1].verdict).toBe("needs-visual-check");
    expect(c[1].license).toBeUndefined();
    expect(c[1].reasons.join()).toMatch(/permission must come from the rights holder/);
  });
  it("records provider failures without throwing, and keeps other providers' results", async () => {
    const f = fakeFetch([
      [/musicbrainz\.org/, () => json({ error: "rate limited" }, 503)],
      [/api\.openverse\.org/, () => json({ results: [{ title: "Taylor Swift Fearless album cover", url: "https://example.org/f.jpg", foreign_landing_url: "https://example.org/f", license: "by", license_version: "4.0", width: 800, height: 800 }] })],
    ]);
    const r = await discoverAlbum({ artist: "Taylor Swift", title: "Fearless" }, ["musicbrainz", "openverse", "brave"], { fetch: f });
    expect(r.failures).toEqual([{ provider: "musicbrainz", message: "musicbrainz: HTTP 503" }]);
    expect(r.candidates.length).toBe(1);
    expect(f.calls.some((u) => u.includes("brave"))).toBe(false); // no key: paid provider never called
  });
  it("records unreachable providers (network down)", async () => {
    const r = await discoverArtist({ name: "Arthur Nery" }, ["wikimedia", "openverse"], { fetch: fakeFetch([]) });
    expect(r.candidates).toEqual([]);
    expect(r.failures.map((x) => x.provider)).toEqual(["wikimedia", "openverse"]);
    expect(r.failures[0].message).toMatch(/unreachable/);
  });
});

describe("review page", () => {
  it("escapes provider text and never links image-search thumbnails as commands for rejected items", () => {
    const html = renderReviewPage(
      [{ key: "album:x", kind: "album", id: "x", label: "A <b>", candidates: [
        { provider: "brave", query: "q", imageUrl: "https://e.com/a.jpg", sourcePage: "https://e.com/a", title: "<script>alert(1)</script>", verdict: "needs-visual-check", reasons: ["r"] },
        { provider: "brave", query: "q", imageUrl: "https://e.com/b.jpg", sourcePage: "https://e.com/b", title: "b", verdict: "rejected", reasons: ["wrong"] },
      ] }],
      [],
      "now",
    );
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("album:x --candidate=0");
    expect(html).not.toContain("--candidate=1");
  });
});
