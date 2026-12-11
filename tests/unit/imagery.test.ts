import { ARTISTS } from "@/data/artists";
import { describe, expect, it } from "vitest";
import { normAlbum, pickAlbum, type ItunesAlbum } from "@/lib/itunes";
import { isFreeLicense, pageImageName, portraitFromCommons, resizeCommonsThumb, stripHtml } from "@/lib/wikimedia";
import { ARTWORK_OVERRIDES, WIKIPEDIA_TITLES } from "@/data/artwork";
import { ARTIST_MAP } from "@/lib/catalog";
import { ENVIRONMENTS, environmentFor } from "@/lib/environments";
import { PLAYLISTS } from "@/lib/catalog";

const art = "https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg";

describe("Apple album matching", () => {
  it("normalises singles and editions", () => {
    expect(normAlbum("Pagsamo - Single")).toBe("pagsamo");
    expect(normAlbum("Daydream (Deluxe Edition)")).toBe("daydream");
  });

  it("prefers the exact album over deluxe editions, compilations and other artists", () => {
    const results: ItunesAlbum[] = [
      { collectionName: "Daydream (Deluxe Edition)", artistName: "Mariah Carey", artworkUrl100: art + "?deluxe" },
      { collectionName: "#1's", artistName: "Mariah Carey", artworkUrl100: art },
      { collectionName: "Daydream", artistName: "Karaoke Band", artworkUrl100: art + "?other" },
      { collectionName: "Daydream", artistName: "Mariah Carey", artworkUrl100: art + "?exact" },
    ];
    expect(pickAlbum(results, "Daydream", "Mariah Carey")?.artworkUrl100).toBe(art + "?exact");
    expect(pickAlbum(results.slice(0, 2), "Daydream", "Mariah Carey")?.artworkUrl100).toBe(art + "?deluxe");
    expect(pickAlbum(results.slice(1, 3), "Daydream", "Mariah Carey")).toBeUndefined();
  });

  it("matches singles and parenthesised titles", () => {
    expect(pickAlbum([{ collectionName: "Pagsamo - Single", artistName: "Arthur Nery", artworkUrl100: art }], "Pagsamo - Single", "Arthur Nery")).toBeDefined();
    expect(pickAlbum([{ collectionName: "÷ (Deluxe)", artistName: "Ed Sheeran", artworkUrl100: art }], "÷ (Divide)", "Ed Sheeran")).toBeDefined();
  });
});

describe("Wikimedia portraits", () => {
  it("rejects disambiguation and missing pages", () => {
    expect(pageImageName({ query: { pages: [{ title: "X", pageimage: "a.jpg", pageprops: { disambiguation: "" } }] } })).toBeNull();
    expect(pageImageName({ query: { pages: [{ title: "X", missing: true }] } })).toBeNull();
    expect(pageImageName({ query: { pages: [{ title: "SZA", pageimage: "SZA_2018.jpg" }] } })).toBe("SZA_2018.jpg");
  });

  it("accepts only free licences", () => {
    for (const ok of ["CC BY-SA 4.0", "CC BY 2.0", "CC0", "Public domain"]) expect(isFreeLicense(ok)).toBe(true);
    for (const bad of ["Non-free", "Fair use", undefined, "All rights reserved", ""]) expect(isFreeLicense(bad)).toBe(false);
  });

  it("builds an attributed portrait from Commons metadata", () => {
    const p = portraitFromCommons({
      query: {
        pages: [
          {
            title: "File:SZA_2018.jpg",
            imageinfo: [
              {
                thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/SZA_2018.jpg/640px-SZA_2018.jpg",
                descriptionurl: "https://commons.wikimedia.org/wiki/File:SZA_2018.jpg",
                extmetadata: { LicenseShortName: { value: "CC BY 2.0" }, Artist: { value: '<a href="//x">Jane &amp; Co</a>' }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/2.0" } },
              },
            ],
          },
        ],
      },
    });
    expect(p?.attribution).toBe("Photo: Jane & Co · CC BY 2.0");
    expect(p?.license).toBe("CC BY 2.0");
    expect(p?.url).toContain("upload.wikimedia.org");
    expect(portraitFromCommons({ query: { pages: [{ title: "File:x.jpg", missing: true }] } })).toBeNull();
    expect(portraitFromCommons({ query: { pages: [{ title: "File:x.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/x.jpg", extmetadata: { LicenseShortName: { value: "Non-free" } } }] }] } })).toBeNull();
  });

  it("strips HTML and resizes thumbnails", () => {
    expect(stripHtml("<span>A&nbsp;B</span>")).toBe("A B");
    expect(resizeCommonsThumb("https://upload.wikimedia.org/a/640px-X.jpg", 320)).toBe("https://upload.wikimedia.org/a/320px-X.jpg");
  });

  it("only references catalogue artists and ships no guessed image URLs", () => {
    // Every entry names an artist AURA has a record for (artists not in the current library simply aren't shown).
    const known = new Set([...ARTISTS.map((a) => a.id), ...ARTIST_MAP.keys()]);
    for (const id of Object.keys(WIKIPEDIA_TITLES)) expect(known.has(id), id).toBe(true);
    expect(ARTWORK_OVERRIDES).toEqual([]);
  });
});

describe("environments", () => {
  it("has a valid environment for every curated playlist and falls back to default", () => {
    for (const p of PLAYLISTS) expect(ENVIRONMENTS[p.id]?.id).toBe(p.id);
    expect(environmentFor("nope").id).toBe("default");
    const hex = /^#[0-9a-f]{6}$/i;
    for (const e of Object.values(ENVIRONMENTS)) for (const k of ["skyTop", "skyMid", "skyHorizon", "fog", "windowColor", "facade"] as const) expect(e[k]).toMatch(hex);
  });
});

describe("playlist weather", () => {
  it("matches the requested atmospheres", () => {
    const e = (id: string) => environmentFor(id);
    expect(e("midnight-thoughts")).toMatchObject({ rain: 1 });
    expect(e("midnight-thoughts").lightning).toBeGreaterThan(0.3);
    expect(e("midnight-thoughts").shootingStars).toBeGreaterThan(0);
    expect(e("soft-hours").petals).toBe(1);
    expect(e("soft-hours").windStrength).toBeLessThan(0.2);
    expect(e("rnb-therapy").shootingStars).toBeGreaterThan(0);
    expect(e("the-nostalgia-room").leaves).toBeGreaterThan(0.5);
    expect(e("aura-originals").stars).toBe(1);
    expect(e("aura-originals").shootingStars).toBeGreaterThanOrEqual(4);
    expect(e("aura-originals").rain).toBe(0);
    for (const env of Object.values(ENVIRONMENTS)) {
      expect(env.windStrength).toBeGreaterThanOrEqual(0);
      expect(env.windStrength).toBeLessThanOrEqual(1);
    }
  });
});
