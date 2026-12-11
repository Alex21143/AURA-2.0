import { describe, expect, it } from "vitest";
import { pickBest, upscaleArtwork, type ItunesResult } from "@/lib/itunes";

const base = { previewUrl: "https://audio-ssl.itunes.apple.com/x.m4a", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg" };

describe("iTunes matching", () => {
  it("prefers the exact title + artist over karaoke and covers", () => {
    const results: ItunesResult[] = [
      { ...base, trackName: "Hero", artistName: "Karaoke Stars", collectionName: "Karaoke Hits" },
      { ...base, trackName: "Hero (Live)", artistName: "Mariah Carey", collectionName: "Live" },
      { ...base, trackName: "Hero", artistName: "Mariah Carey", collectionName: "Music Box", previewUrl: "https://ok" },
    ];
    expect(pickBest(results, "Hero", "Mariah Carey", "Music Box")?.previewUrl).toBe("https://ok");
  });

  it("handles feat. credits, punctuation and accents", () => {
    const results: ItunesResult[] = [{ ...base, trackName: "Get You (feat. Kali Uchis)", artistName: "Daniel Caesar", previewUrl: "https://ok" }];
    expect(pickBest(results, "Get You", "Daniel Caesar", "Freudian")?.previewUrl).toBe("https://ok");
    const opm: ItunesResult[] = [{ ...base, trackName: "Kung 'Di Rin Lang Ikaw (feat. Moira Dela Torre)", artistName: "December Avenue", previewUrl: "https://ok" }];
    expect(pickBest(opm, "Kung 'Di Rin Lang Ikaw", "December Avenue", "")?.previewUrl).toBe("https://ok");
  });

  it("rejects results without a preview or from another artist", () => {
    expect(pickBest([{ trackName: "Hero", artistName: "Mariah Carey" }], "Hero", "Mariah Carey", "")).toBeUndefined();
    expect(pickBest([{ ...base, trackName: "Hero", artistName: "Enrique Iglesias" }], "Hero", "Mariah Carey", "")).toBeUndefined();
  });

  it("upscales artwork urls", () => {
    expect(upscaleArtwork(base.artworkUrl100)).toBe("https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg");
    expect(upscaleArtwork(undefined)).toBeUndefined();
  });
});
