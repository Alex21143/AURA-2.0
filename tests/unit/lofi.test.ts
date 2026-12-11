import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALBUMS, PLAYLISTS, TRACKS } from "@/lib/catalog";
import { LOFI_THEMES, LOFI_VARIANTS, PLAYLIST_THEMES, lofiArtFor, themesFor } from "@/lib/lofiArt";

const pub = (p: string) => path.join(__dirname, "../../public", p);

describe("AURA lo-fi artwork", () => {
  it("ships every theme/variant at both sizes", () => {
    for (const t of LOFI_THEMES) for (let v = 0; v < LOFI_VARIANTS; v++) {
      expect(existsSync(pub(`artwork/lofi/${t}-${v}.webp`))).toBe(true);
      expect(existsSync(pub(`artwork/lofi/${t}-${v}-sm.webp`))).toBe(true);
    }
  });

  it("is deterministic per subject", () => {
    for (const t of TRACKS.slice(0, 20)) expect(lofiArtFor({ kind: "track", id: t.id })).toEqual(lofiArtFor({ kind: "track", id: t.id }));
  });

  it("gives different songs different compositions", () => {
    const srcs = new Set(TRACKS.map((t) => lofiArtFor({ kind: "track", id: t.id }).src));
    expect(srcs.size).toBeGreaterThan(40);
    const album = ALBUMS.find((a) => a.trackIds.length >= 3)!;
    const own = new Set(album.trackIds.map((id) => lofiArtFor({ kind: "track", id }).src));
    expect(own.size).toBeGreaterThan(1);
  });

  it("respects playlist moods", () => {
    for (const p of PLAYLISTS) {
      expect(PLAYLIST_THEMES[p.id]).toBeDefined();
      expect(PLAYLIST_THEMES[p.id]).toContain(lofiArtFor({ kind: "playlist", id: p.id }).theme);
    }
    expect(PLAYLIST_THEMES["soft-hours"]).toEqual(["cloud-nine"]);
    const album = lofiArtFor({ kind: "album", id: "lany-malibu-nights" });
    expect(themesFor({ kind: "album", id: "lany-malibu-nights" })).toContain(album.theme);
  });
});
