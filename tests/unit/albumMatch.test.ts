import { describe, expect, it } from "vitest";
import { matchAlbum, sameArtist, splitTitle, titleKey } from "@/lib/albumMatch";
import { pickAlbum, type ItunesAlbum } from "@/lib/itunes";

const art = "https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg";
const kind = (artistName: string, collectionName: string, artist: string, title: string) => {
  const m = matchAlbum({ artistName, collectionName }, { artist, title });
  return m.ok ? m.kind : "rejected";
};

describe("titleKey / splitTitle", () => {
  it("keeps symbol titles distinct and non-empty", () => {
    expect(titleKey("÷")).toBe("divide");
    expect(titleKey("x")).toBe("x");
    expect(titleKey("#3")).toBe("hash 3");
    expect(titleKey("E=MC²")).toBe("e equals mc2");
    expect(titleKey("X&Y")).toBe("x and y");
  });
  it("separates the base title from bracketed qualifiers and single/EP suffixes", () => {
    expect(splitTitle("÷ (Divide)")).toEqual({ base: "divide", qualifiers: ["divide"], single: false });
    expect(splitTitle("Pagsamo - Single")).toEqual({ base: "pagsamo", qualifiers: [], single: true });
    expect(splitTitle("Fearless (Taylor's Version)").qualifiers).toEqual(["taylors version"]);
  });
});

describe("matchAlbum: the cases from the image audit", () => {
  it("Ed Sheeran ÷ (Divide) never matches x (Deluxe Edition)", () => {
    expect(kind("Ed Sheeran", "x (Deluxe Edition)", "Ed Sheeran", "÷ (Divide)")).toBe("rejected");
    expect(kind("Ed Sheeran", "÷", "Ed Sheeran", "÷ (Divide)")).toBe("exact");
    expect(kind("Ed Sheeran", "÷ (Deluxe)", "Ed Sheeran", "÷ (Divide)")).toBe("edition");
    expect(kind("Ed Sheeran", "x", "Ed Sheeran", "x (Multiply)")).toBe("exact");
    expect(kind("Ed Sheeran", "÷", "Ed Sheeran", "x (Multiply)")).toBe("rejected");
  });
  it("Taylor Swift Fearless is not replaced by Fearless (Taylor's Version)", () => {
    expect(kind("Taylor Swift", "Fearless (Taylor's Version)", "Taylor Swift", "Fearless")).toBe("rejected");
    expect(kind("Taylor Swift", "Fearless", "Taylor Swift", "Fearless")).toBe("exact");
    expect(kind("Taylor Swift", "Fearless (Platinum Edition)", "Taylor Swift", "Fearless")).toBe("edition");
  });
  it("Ben&Ben only matches Ben&Ben, and the right album", () => {
    expect(kind("Ben&Ben", "Ben&Ben", "Ben&Ben", "Ben&Ben")).toBe("exact");
    expect(kind("Ben & Ben", "Limasawa Street", "Ben&Ben", "Limasawa Street")).toBe("exact");
    expect(kind("Ben&Ben", "Limasawa Street", "Ben&Ben", "Ben&Ben")).toBe("rejected");
    expect(kind("Ben&Ben", "Ben&Ben Live at the Arena", "Ben&Ben", "Ben&Ben")).toBe("rejected");
    expect(kind("Ben Platt", "Ben&Ben", "Ben&Ben", "Ben&Ben")).toBe("rejected");
  });
  it("Juan Karlos's self-titled album needs the same artist", () => {
    expect(kind("juan karlos", "juan karlos", "Juan Karlos", "juan karlos")).toBe("exact");
    expect(kind("Juan Karlos Labajo Band", "juan karlos", "Juan Karlos", "juan karlos")).toBe("rejected");
  });
  it("Boomerang (Original Soundtrack) is a soundtrack match, never another Boyz II Men album", () => {
    expect(kind("Various Artists", "Boomerang (Original Soundtrack)", "Boyz II Men", "Boomerang (Original Soundtrack)")).toBe("soundtrack");
    expect(kind("Various Artists", "Boomerang (Original Motion Picture Soundtrack)", "Boyz II Men", "Boomerang (Original Soundtrack)")).toBe("soundtrack");
    expect(kind("Boyz II Men", "II", "Boyz II Men", "Boomerang (Original Soundtrack)")).toBe("rejected");
    expect(kind("Various Artists", "Boomerang", "Boyz II Men", "II")).toBe("rejected");
  });
  it("rejects live, remix and karaoke versions and unknown qualifiers", () => {
    expect(kind("Adele", "21 (Live)", "Adele", "21")).toBe("rejected");
    expect(kind("Adele", "30 (Remixes)", "Adele", "30")).toBe("rejected");
    expect(kind("Adele", "21 (Japan Exclusive Commentary)", "Adele", "21")).toBe("rejected");
  });
  it("accepts collaboration credits that include the artist", () => {
    expect(sameArtist("Bruno Mars, Anderson .Paak & Silk Sonic", "Silk Sonic")).toBe(true);
    expect(sameArtist("Lana Del Rey", "LANY")).toBe(false);
  });
});

describe("pickAlbum (runtime) uses the strict matcher", () => {
  it("prefers the exact release and never picks a different album", () => {
    const results: ItunesAlbum[] = [
      { collectionName: "x (Deluxe Edition)", artistName: "Ed Sheeran", artworkUrl100: art + "?x" },
      { collectionName: "÷ (Deluxe)", artistName: "Ed Sheeran", artworkUrl100: art + "?divide-deluxe" },
      { collectionName: "÷", artistName: "Ed Sheeran", artworkUrl100: art + "?divide" },
    ];
    expect(pickAlbum(results, "÷ (Divide)", "Ed Sheeran")?.artworkUrl100).toBe(art + "?divide");
    expect(pickAlbum(results.slice(0, 1), "÷ (Divide)", "Ed Sheeran")).toBeUndefined();
    expect(pickAlbum([{ collectionName: "Fearless (Taylor's Version)", artistName: "Taylor Swift", artworkUrl100: art }], "Fearless", "Taylor Swift")).toBeUndefined();
  });
});
