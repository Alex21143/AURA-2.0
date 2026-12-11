/**
 * Artwork & imagery data.
 *
 * AURA never hardcodes guessed image URLs. Real imagery is resolved at runtime from
 * authorised sources and normalised into `ArtworkRecord`s:
 *   - Album covers  → Apple Music catalog (iTunes Search API, same source as previews).
 *   - Artist photos → Wikimedia Commons, via the artist's Wikipedia article image, and
 *                      ONLY when the file carries a free licence (CC / public domain).
 * If nothing authorised is found, or an image fails to load, the generated artwork is used.
 *
 * You can pin specific images by adding entries to ARTWORK_OVERRIDES (for example official
 * press photos you have permission to use). Overrides always win over runtime lookups.
 */

export type ArtworkSource = "apple-music" | "wikimedia-commons" | "override" | "approved";

export interface ArtworkRecord {
  artistId?: string;
  artistPortraitUrl?: string;
  albumId?: string;
  albumArtworkUrl?: string;
  source: ArtworkSource;
  /** Human-readable credit, e.g. "Photo: Jane Doe · CC BY-SA 4.0" or "Artwork via Apple Music". */
  attribution: string;
  /** Where the credit links to (Commons file page, Apple Music album page, …). */
  attributionUrl?: string;
  license?: string;
  licenseUrl?: string;
  /** Always available: the generated artwork used while loading and whenever the real image fails. */
  fallbackArtwork: "generated";
}

export const ARTWORK_OVERRIDES: ArtworkRecord[] = [
  // Example (only add images you are licensed to use):
  // {
  //   artistId: "arthur-nery",
  //   artistPortraitUrl: "https://example.com/press/arthur-nery.jpg",
  //   source: "override",
  //   attribution: "Photo courtesy of Viva Records",
  //   attributionUrl: "https://example.com/press",
  //   fallbackArtwork: "generated",
  // },
];

/**
 * English Wikipedia article titles used to find each artist's lead image on Wikimedia Commons.
 * Redirects are followed; disambiguation pages and non-free images are rejected.
 */
export const WIKIPEDIA_TITLES: Record<string, string> = {
  "mariah-carey": "Mariah Carey",
  "the-script": "The Script",
  lany: "LANY",
  "arthur-nery": "Arthur Nery",
  "boyz-ii-men": "Boyz II Men",
  "daniel-caesar": "Daniel Caesar",
  "kali-uchis": "Kali Uchis",
  her: "H.E.R.",
  giveon: "Giveon",
  sza: "SZA",
  "frank-ocean": "Frank Ocean",
  "brent-faiyaz": "Brent Faiyaz",
  usher: "Usher (musician)",
  "alicia-keys": "Alicia Keys",
  "brian-mcknight": "Brian McKnight",
  "toni-braxton": "Toni Braxton",
  "ne-yo": "Ne-Yo",
  "bruno-mars": "Bruno Mars",
  "silk-sonic": "Silk Sonic",
  "the-weeknd": "The Weeknd",
  "jhene-aiko": "Jhené Aiko",
  "ed-sheeran": "Ed Sheeran",
  "lewis-capaldi": "Lewis Capaldi",
  adele: "Adele",
  "sam-smith": "Sam Smith",
  "john-mayer": "John Mayer",
  coldplay: "Coldplay",
  onerepublic: "OneRepublic",
  "the-1975": "The 1975",
  "goo-goo-dolls": "Goo Goo Dolls",
  train: "Train (band)",
  lifehouse: "Lifehouse (band)",
  "maroon-5": "Maroon 5",
  "backstreet-boys": "Backstreet Boys",
  westlife: "Westlife",
  "calum-scott": "Calum Scott",
  "james-arthur": "James Arthur",
  lauv: "Lauv",
  "jeremy-zucker": "Jeremy Zucker",
  "harry-styles": "Harry Styles",
  "dua-lipa": "Dua Lipa",
  "olivia-rodrigo": "Olivia Rodrigo",
  "taylor-swift": "Taylor Swift",
  "matchbox-twenty": "Matchbox Twenty",
  "ben-and-ben": "Ben&Ben",
  "moira-dela-torre": "Moira Dela Torre",
  "december-avenue": "December Avenue (band)",
  "zack-tabudlo": "Zack Tabudlo",
  "juan-karlos": "Juan Karlos Labajo",
  "iv-of-spades": "IV of Spades",
  "jason-dhakal": "Jason Dhakal",
  "will-i-am": "will.i.am",
  // "aura-studio" is AURA's own project: always generated artwork.
};

/**
 * Other names a Commons file may use for the artist (legal names, stylisations, members of a
 * duo). Used only to *confirm* that a photo depicts the artist — never to search for one.
 */
export const ARTIST_ALIASES: Record<string, string[]> = {
  usher: ["Usher Raymond"],
  "ne-yo": ["Shaffer Smith", "NeYo"],
  her: ["H.E.R.", "Gabriella Wilson", "Gabi Wilson"],
  sza: ["Solana Rowe", "Solána Rowe"],
  "the-weeknd": ["Abel Tesfaye", "Weeknd"],
  "will-i-am": ["William Adams", "will.i.am"],
  giveon: ["Giveon Evans"],
  "juan-karlos": ["Juan Karlos Labajo", "Juan Karlos"],
  "ben-and-ben": ["Ben and Ben", "Ben & Ben"],
  "silk-sonic": ["Bruno Mars", "Anderson .Paak", "Anderson Paak"],
  "moira-dela-torre": ["Moira Dela Torre", "Moira"],
  "jhene-aiko": ["Jhene Aiko"],
  "december-avenue": ["December Avenue"],
  "iv-of-spades": ["IV of Spades"],
};
