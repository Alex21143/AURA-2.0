import { describe, expect, it } from "vitest";
import { ALBUMS, ALL_ARTISTS, ARTIST_MAP, DEFAULT_TRACK_ID, FEATURED_ARTIST_IDS, LIBRARY, LIBRARY_ORDER, PLAYLISTS, TRACKS, TRACK_MAP, TRENDING_TRACK_IDS } from "@/lib/catalog";
import { mediaUrl } from "@/lib/media";

describe("catalog", () => {
  it("has roughly 100+ tracks with unique ids", () => {
    expect(TRACKS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(TRACKS.length);
  });

  it("includes the requested core artists", () => {
    for (const id of ["mariah-carey", "the-script", "lany", "arthur-nery"]) {
      expect(ARTIST_MAP.get(id)?.trackIds.length ?? 0).toBeGreaterThanOrEqual(5);
    }
  });

  it("keeps the curated playlists that the library can fill, and every track in them resolves", () => {
    // Playlists are curated by name; songs that aren't in the user's library are left out, and a
    // playlist with fewer than 4 of its songs isn't shown.
    expect(PLAYLISTS.length).toBeGreaterThanOrEqual(5);
    for (const p of PLAYLISTS) {
      expect(p.trackIds.length).toBeGreaterThanOrEqual(4);
      for (const id of p.trackIds) expect(TRACK_MAP.has(id)).toBe(true);
    }
  });

  it("derives albums and artists consistently", () => {
    for (const album of ALBUMS) {
      for (const id of album.trackIds) expect(TRACK_MAP.get(id)?.albumId).toBe(album.id);
    }
    for (const artist of ALL_ARTISTS) expect(artist.trackIds.length).toBeGreaterThan(0);
    for (const id of FEATURED_ARTIST_IDS) expect(ARTIST_MAP.has(id)).toBe(true);
    expect(TRENDING_TRACK_IDS.length).toBe(10);
  });

  it("is exactly the imported library: every track is one of the user's files, with the file's real length", () => {
    expect(TRACKS.length).toBe(LIBRARY.tracks.length);
    const byId = new Map(LIBRARY.tracks.map((t) => [t.id, t]));
    for (const t of TRACKS) {
      const file = byId.get(t.id)!;
      expect(t.source).toEqual({ kind: "file", url: mediaUrl(file.file) });
      expect(t.duration).toBe(Math.round(file.duration));
    }
    // No previews, no external streams, no AURA-generated audio.
    expect(TRACKS.some((t) => t.source.kind !== "file")).toBe(false);
  });

  it("selects Alice — GDee by default, ahead of the rest of the library", () => {
    expect(DEFAULT_TRACK_ID).toBe("gdee--alice");
    const alice = TRACK_MAP.get(DEFAULT_TRACK_ID!)!;
    expect(alice.title).toBe("Alice");
    expect(alice.artist).toBe("GDee");
    expect(alice.source).toEqual({ kind: "file", url: "/media/Gdee/GDEE%20-%20Alice.mp3" });
    expect(LIBRARY_ORDER[0]).toBe(DEFAULT_TRACK_ID);
    expect(new Set(LIBRARY_ORDER).size).toBe(TRACKS.length);
  });
});
