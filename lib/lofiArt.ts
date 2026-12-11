import { ALBUM_MAP, PLAYLISTS, getTrack, hashString } from "@/lib/catalog";

/**
 * AURA's original lo-fi illustrations (painted by scripts/generate-lofi-art.py and shipped
 * in /public/artwork/lofi). They stand in when no official artwork exists. Assignment is
 * deterministic (hash of the id + the playlist mood), so a song keeps its artwork forever.
 *
 * They are AURA illustrations, never presented as an album's real cover: album titles are
 * not printed on them and their alt text says official artwork is unavailable.
 */

export const LOFI_THEMES = ["moonlight", "shooting-stars", "cloud-nine", "midnight-city", "rainy-nights", "sunset-dreams", "nostalgia"] as const;
export type LofiTheme = (typeof LOFI_THEMES)[number];
export const LOFI_VARIANTS = 10;

export const THEME_LABELS: Record<LofiTheme, string> = {
  moonlight: "Moonlight",
  "shooting-stars": "Shooting Stars",
  "cloud-nine": "Cloud Nine",
  "midnight-city": "Midnight City",
  "rainy-nights": "Rainy Nights",
  "sunset-dreams": "Sunset Dreams",
  nostalgia: "Nostalgia",
};

/** Dominant light of each theme — used to tint the world and glass when lo-fi art is showing. */
export const THEME_ACCENTS: Record<LofiTheme, string> = {
  moonlight: "#9886ee",
  "shooting-stars": "#e2a6d9",
  "cloud-nine": "#b8c6f5",
  "midnight-city": "#a18ae6",
  "rainy-nights": "#8597ea",
  "sunset-dreams": "#f2a684",
  nostalgia: "#e7b68c",
};

export const PLAYLIST_THEMES: Record<string, LofiTheme[]> = {
  "midnight-thoughts": ["moonlight", "shooting-stars"],
  "soft-hours": ["cloud-nine"],
  "rnb-therapy": ["moonlight", "midnight-city"],
  "the-nostalgia-room": ["nostalgia", "sunset-dreams"],
  "opm-after-hours": ["midnight-city", "sunset-dreams"],
  "aura-originals": ["shooting-stars", "moonlight"],
  "start-here": ["shooting-stars", "moonlight"],
  "heartbreak-season": ["rainy-nights", "moonlight"],
  "lany-after-dark": ["midnight-city", "rainy-nights"],
  "mariahs-classics": ["sunset-dreams", "shooting-stars"],
  "the-script-collection": ["rainy-nights", "midnight-city"],
  "main-character-energy": ["cloud-nine", "sunset-dreams"],
};

const GENRE_THEMES: Record<string, LofiTheme[]> = {
  OPM: ["midnight-city", "sunset-dreams"],
  Ballad: ["rainy-nights", "moonlight"],
  "Soft Rock": ["nostalgia", "cloud-nine"],
  Acoustic: ["cloud-nine", "nostalgia"],
  "Alternative R&B": ["moonlight", "midnight-city"],
  "Contemporary R&B": ["midnight-city", "moonlight"],
  "R&B": ["moonlight", "sunset-dreams"],
  Soul: ["sunset-dreams", "nostalgia"],
  "Pop Rock": ["shooting-stars", "nostalgia"],
  Pop: ["shooting-stars", "cloud-nine"],
  Ambient: ["shooting-stars", "moonlight"],
};

/** The curated playlist that holds most of an album's songs defines its mood. */
const albumMood = (() => {
  const map = new Map<string, string>();
  const counts = new Map<string, Map<string, number>>();
  for (const p of PLAYLISTS) {
    for (const id of p.trackIds) {
      const albumId = getTrack(id)?.albumId;
      if (!albumId) continue;
      const c = counts.get(albumId) ?? new Map<string, number>();
      c.set(p.id, (c.get(p.id) ?? 0) + 1);
      counts.set(albumId, c);
    }
  }
  for (const [albumId, c] of counts) {
    // Prefer mood playlists over artist collections when tied.
    const best = [...c.entries()].sort((a, b) => b[1] - a[1] || Number(/collection|classics|after-dark/.test(a[0])) - Number(/collection|classics|after-dark/.test(b[0])))[0];
    if (best) map.set(albumId, best[0]);
  }
  return map;
})();

function themesForAlbum(albumId: string): LofiTheme[] {
  const mood = albumMood.get(albumId);
  if (mood && PLAYLIST_THEMES[mood]) return PLAYLIST_THEMES[mood];
  const album = ALBUM_MAP.get(albumId);
  const first = album ? getTrack(album.trackIds[0]) : undefined;
  return (first && GENRE_THEMES[first.genres[0]]) || [...LOFI_THEMES];
}

export interface LofiArt {
  theme: LofiTheme;
  variant: number;
  src: string;
  srcSmall: string;
}

function pick(themes: LofiTheme[], key: string): LofiArt {
  const theme = themes[hashString(`${key}:theme`) % themes.length];
  const variant = hashString(`${key}:variant`) % LOFI_VARIANTS;
  return { theme, variant, src: `/artwork/lofi/${theme}-${variant}.webp`, srcSmall: `/artwork/lofi/${theme}-${variant}-sm.webp` };
}

export type LofiSubject =
  | { kind: "album"; id: string }
  | { kind: "track"; id: string }
  | { kind: "playlist"; id: string }
  | { kind: "artist"; id: string };

export function lofiArtFor(subject: LofiSubject): LofiArt {
  switch (subject.kind) {
    case "playlist":
      return pick(PLAYLIST_THEMES[subject.id] ?? ["moonlight", "shooting-stars", "cloud-nine", "sunset-dreams"], `playlist:${subject.id}`);
    case "album":
      return pick(themesForAlbum(subject.id), `album:${subject.id}`);
    case "track": {
      const t = getTrack(subject.id);
      return pick(t ? themesForAlbum(t.albumId) : ["moonlight"], `track:${subject.id}`);
    }
    case "artist":
      return pick(["midnight-city", "moonlight", "sunset-dreams", "shooting-stars"], `artist:${subject.id}`);
  }
}

export function themesFor(subject: LofiSubject): LofiTheme[] {
  if (subject.kind === "playlist") return PLAYLIST_THEMES[subject.id] ?? [];
  if (subject.kind === "album") return themesForAlbum(subject.id);
  if (subject.kind === "track") {
    const t = getTrack(subject.id);
    return t ? themesForAlbum(t.albumId) : [];
  }
  return [];
}
