import { describe, expect, it } from "vitest";
import { normalize, search } from "@/lib/search";

describe("search", () => {
  it("normalizes case, accents and punctuation", () => {
    expect(normalize("  Kung 'Di Rin Lang IKAW ")).toBe("kung di rin lang ikaw");
    expect(normalize("Beyoncé")).toBe("beyonce");
  });

  it("returns nothing for an empty query", () => {
    expect(search("   ").total).toBe(0);
  });

  it("finds Mariah Carey as an artist and her songs", () => {
    const r = search("mariah carey");
    expect(r.artists[0]?.id).toBe("mariah-carey");
    expect(r.tracks.length).toBeGreaterThanOrEqual(10);
    expect(r.tracks.every((t) => t.subtitle.includes("Mariah Carey"))).toBe(true);
    expect(r.playlists.some((p) => p.id === "mariahs-classics")).toBe(true);
  });

  it("is case-insensitive and matches partial titles", () => {
    expect(search("MALIBU").tracks.some((t) => t.title === "Malibu Nights")).toBe(true);
    expect(search("malib").albums.some((a) => a.title === "Malibu Nights")).toBe(true);
    expect(search("man who").tracks[0]?.title).toBe("The Man Who Can't Be Moved");
  });

  it("matches artist, album and cross-field queries", () => {
    expect(search("lany").artists[0]?.id).toBe("lany");
    expect(search("science & faith").albums[0]?.title).toBe("Science & Faith");
    expect(search("mariah hero").tracks[0]?.title).toBe("Hero");
  });

  it("includes user playlists", () => {
    const r = search("road trip", [{ id: "my-1", title: "Road Trip", description: "", trackIds: [], createdAt: 0, updatedAt: 0 }]);
    expect(r.playlists[0]?.id).toBe("my-1");
    expect(r.playlists[0]?.href).toBe("/playlists/my-1");
  });

  it("returns a no-result state for gibberish", () => {
    expect(search("zzqxjv").total).toBe(0);
  });
});
