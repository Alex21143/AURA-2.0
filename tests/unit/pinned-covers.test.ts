import { describe, expect, it } from "vitest";
import manifest from "@/data/album-artwork.json";
import { ARTISTS } from "@/data/artists";
import { TRACK_ROWS } from "@/data/tracks";
import { ALBUMS, slugify } from "@/lib/catalog";
import { allowedByCsp, sameRelease } from "@/lib/imageAudit";
import type { PinnedAlbumArtwork } from "@/lib/localImages";

const pins = (manifest as { albums: Record<string, PinnedAlbumArtwork> }).albums;
// Albums AURA knows: those in the current library, plus every album of AURA's reference catalog
// (data/tracks.ts). Pins for albums that aren't in the library are kept, just not shown.
const reference = TRACK_ROWS.map(([, artistRef, album]) => {
  const primary = Array.isArray(artistRef) ? artistRef[0] : artistRef;
  return { id: slugify(`${primary} ${album}`), title: album, artist: ARTISTS.find((a) => a.id === primary)?.name ?? primary };
});
const byId = new Map<string, { title: string; artist: string }>([...reference.map((a) => [a.id, a] as const), ...ALBUMS.map((a) => [a.id, a] as const)]);

describe("pinned Apple covers (data/album-artwork.json)", () => {
  it("every pin belongs to a known album and is a provider-hosted 600px Apple cover", () => {
    for (const [id, p] of Object.entries(pins)) {
      expect(byId.has(id), id).toBe(true);
      expect(p.origin ?? "apple").toBe("apple");
      expect(allowedByCsp(p.url), id).toBe(true);
      expect(p.url).toMatch(/^https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\/.+\/600x600bb\.jpg$/);
      expect(Math.min(p.width, p.height), id).toBeGreaterThanOrEqual(300);
      expect(p.storeUrl).toBe(`https://music.apple.com/us/album/${p.collectionId}`);
    }
  });

  it("pins match the exact release, or carry a note saying how they were checked by eye", () => {
    for (const [id, p] of Object.entries(pins)) {
      const exact = sameRelease({ artistName: p.artistName, collectionName: p.collectionName }, byId.get(id)!);
      if (!exact) expect(p.visualMatch?.note, `${id}: ${p.artistName} — ${p.collectionName}`).toBeTruthy();
    }
  });

  it("no two albums share a cover, and re-recordings are never pinned", () => {
    const urls = Object.values(pins).map((p) => p.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(Object.values(pins).some((p) => /taylor.?s version/i.test(p.collectionName))).toBe(false);
    expect(pins["taylor-swift-fearless"]?.collectionName).toBe("Fearless");
    expect(pins["ed-sheeran-divide-divide"]?.collectionName).toBe("÷");
  });
});
