import { ALBUMS, ALL_ARTISTS, PLAYLISTS, TRACKS } from "@/lib/catalog";
import type { UserPlaylist } from "@/lib/types";

export type SearchKind = "track" | "artist" | "album" | "playlist";

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  score: number;
}

export interface SearchResults {
  query: string;
  tracks: SearchResult[];
  artists: SearchResult[];
  albums: SearchResult[];
  playlists: SearchResult[];
  /** Best results across all categories, ranked — used for suggestions and "Top result". */
  top: SearchResult[];
  total: number;
}

export function normalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

interface IndexEntry {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  primary: string; // normalized title
  secondary: string; // normalized artist/album/etc
  weight: number;
}

function buildStaticIndex(): IndexEntry[] {
  const entries: IndexEntry[] = [];
  for (const t of TRACKS) {
    entries.push({
      kind: "track",
      id: t.id,
      title: t.title,
      subtitle: `${t.artist} · ${t.album}`,
      href: `/albums/${t.albumId}?track=${encodeURIComponent(t.id)}`,
      primary: normalize(t.title),
      secondary: normalize(`${t.artist} ${t.album} ${t.genres.join(" ")}`),
      weight: 1,
    });
  }
  for (const a of ALL_ARTISTS) {
    entries.push({
      kind: "artist",
      id: a.id,
      title: a.name,
      subtitle: `Artist · ${a.genres.slice(0, 2).join(", ")}`,
      href: `/artists/${a.id}`,
      primary: normalize(a.name),
      secondary: normalize(a.genres.join(" ")),
      weight: 1.15,
    });
  }
  for (const al of ALBUMS) {
    entries.push({
      kind: "album",
      id: al.id,
      title: al.title,
      subtitle: `Album · ${al.artist} · ${al.year}`,
      href: `/albums/${al.id}`,
      primary: normalize(al.title),
      secondary: normalize(al.artist),
      weight: 0.95,
    });
  }
  for (const p of PLAYLISTS) {
    entries.push({
      kind: "playlist",
      id: p.id,
      title: p.title,
      subtitle: `Playlist · ${p.tagline}`,
      href: `/playlists/${p.id}`,
      primary: normalize(p.title),
      secondary: normalize(`${p.tagline} ${p.description}`),
      weight: 1.05,
    });
  }
  return entries;
}

let staticIndex: IndexEntry[] | null = null;
function getStaticIndex(): IndexEntry[] {
  if (!staticIndex) staticIndex = buildStaticIndex();
  return staticIndex;
}

function scoreField(field: string, q: string, tokens: string[]): number {
  if (!field) return 0;
  if (field === q) return 100;
  if (field.startsWith(q)) return 80;
  const words = field.split(" ");
  if (words.some((w) => w.startsWith(q))) return 65;
  if (field.includes(q)) return 50;
  // every token matches the start of some word (e.g. "man moved" → "The Man Who Can't Be Moved")
  if (tokens.length > 1 && tokens.every((tok) => words.some((w) => w.startsWith(tok)))) return 45;
  return 0;
}

function scoreEntry(entry: IndexEntry, q: string, tokens: string[]): number {
  const p = scoreField(entry.primary, q, tokens);
  const s = scoreField(entry.secondary, q, tokens) * 0.6;
  let best = Math.max(p, s);
  if (!best && tokens.length > 1) {
    // cross-field: "mariah hero" → title "hero" + artist "mariah"
    const all = `${entry.primary} ${entry.secondary}`.split(" ");
    if (tokens.every((tok) => all.some((w) => w.startsWith(tok)))) best = 40;
  }
  return best * entry.weight;
}

export function search(rawQuery: string, userPlaylists: UserPlaylist[] = [], limitPerKind = 24): SearchResults {
  const q = normalize(rawQuery);
  const empty: SearchResults = { query: rawQuery, tracks: [], artists: [], albums: [], playlists: [], top: [], total: 0 };
  if (!q) return empty;
  const tokens = q.split(" ").filter(Boolean);

  const userEntries: IndexEntry[] = userPlaylists.map((p) => ({
    kind: "playlist",
    id: p.id,
    title: p.title,
    subtitle: `Your playlist · ${p.trackIds.length} songs`,
    href: `/playlists/${p.id}`,
    primary: normalize(p.title),
    secondary: normalize(p.description),
    weight: 1.1,
  }));

  const buckets: Record<SearchKind, SearchResult[]> = { track: [], artist: [], album: [], playlist: [] };
  for (const entry of [...getStaticIndex(), ...userEntries]) {
    const score = scoreEntry(entry, q, tokens);
    if (score <= 0) continue;
    buckets[entry.kind].push({
      kind: entry.kind,
      id: entry.id,
      title: entry.title,
      subtitle: entry.subtitle,
      href: entry.href,
      score,
    });
  }
  const byScore = (a: SearchResult, b: SearchResult) => b.score - a.score || a.title.localeCompare(b.title);
  for (const list of Object.values(buckets)) list.sort(byScore);

  const all = [...buckets.track, ...buckets.artist, ...buckets.album, ...buckets.playlist].sort(byScore);
  return {
    query: rawQuery,
    tracks: buckets.track.slice(0, limitPerKind),
    artists: buckets.artist.slice(0, limitPerKind),
    albums: buckets.album.slice(0, limitPerKind),
    playlists: buckets.playlist.slice(0, limitPerKind),
    top: all.slice(0, 8),
    total: all.length,
  };
}
