import { beforeEach, describe, expect, it } from "vitest";
import { useLibrary } from "@/store/library";
import { TRACKS } from "@/lib/catalog";

const lib = () => useLibrary.getState();

beforeEach(() => useLibrary.setState({ playlists: [], favoritePlaylists: [], recentSearches: [] }));

describe("library store", () => {
  it("creates, renames and deletes playlists", () => {
    const pl = lib().createPlaylist("  Late   Drives ");
    expect(pl.title).toBe("Late Drives");
    expect(pl.id.startsWith("my-")).toBe(true);
    lib().renamePlaylist(pl.id, "Night Drives", "windows down");
    expect(lib().playlists[0].title).toBe("Night Drives");
    expect(lib().playlists[0].description).toBe("windows down");
    lib().renamePlaylist(pl.id, "   ");
    expect(lib().playlists[0].title).toBe("Night Drives");
    lib().toggleFavoritePlaylist(pl.id);
    lib().deletePlaylist(pl.id);
    expect(lib().playlists).toHaveLength(0);
    expect(lib().favoritePlaylists).toHaveLength(0);
  });

  it("adds songs without duplicates and removes by position", () => {
    const pl = lib().createPlaylist("Mix");
    expect(lib().addToPlaylist(pl.id, [TRACKS[0].id, TRACKS[1].id, "bogus"])).toBe(2);
    expect(lib().addToPlaylist(pl.id, [TRACKS[0].id])).toBe(0);
    lib().removeFromPlaylist(pl.id, 0);
    expect(lib().playlists[0].trackIds).toEqual([TRACKS[1].id]);
  });

  it("keeps a short, de-duplicated recent search history", () => {
    for (const q of ["lany", "LANY", "mariah", "x"]) lib().addRecentSearch(q);
    expect(lib().recentSearches).toEqual(["mariah", "LANY"]);
  });
});
