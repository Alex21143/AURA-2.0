import { ARTISTS } from "@/data/artists";
import { PLAYLIST_DEFINITIONS } from "@/data/playlists";
import library from "@/data/library.json";
import { getRemoteTrack, hasRemoteTrack } from "@/lib/remoteTracks";
import type { Album, Artist, ArtistRecord, CuratedPlaylist, Genre, Track } from "@/lib/types";
import { playableDuration } from "@/lib/playback";
import { mediaUrl } from "@/lib/media";

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/÷/g, "divide")
    .replace(/[²]/g, "2")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseDuration(value: string): number {
  const [m, s] = value.split(":").map(Number);
  return m * 60 + s;
}

/**
 * AURA's music library is the user's own audio files: data/library.json, generated from music/ by
 * `npm run music:import`. Every track plays its real file, in full, from the music storage
 * (lib/media.ts). Artist records (data/artists.ts) supply names, hues and short blurbs for artists
 * AURA already knew; new artists get a neutral record (no invented biography).
 */
export interface LibraryTrack {
  id: string;
  file: string;
  title: string;
  artists: string[];
  artistIds: string[];
  album: string;
  year: number | null;
  trackNumber: number | null;
  genres: string[];
  duration: number;
  cover?: string;
}
export const LIBRARY = library as unknown as { defaultTrackId: string | null; tracks: LibraryTrack[]; artistImages: Record<string, string> };

const KNOWN_GENRES = new Set<string>(["R&B", "Contemporary R&B", "Alternative R&B", "Soul", "Pop", "Pop Rock", "Soft Rock", "Ballad", "Acoustic", "OPM", "Ambient"]);

function buildArtistRecords(): ArtistRecord[] {
  const known = new Map(ARTISTS.map((a) => [a.id, a]));
  const out = new Map<string, ArtistRecord>();
  for (const t of LIBRARY.tracks)
    t.artistIds.forEach((id, i) => {
      if (out.has(id)) return;
      const rec = known.get(id);
      out.set(id, rec ?? { id, name: t.artists[i] ?? id, genres: [], hue: hashString(id) % 360, blurb: "" });
    });
  return [...out.values()];
}

const ARTIST_RECORDS = buildArtistRecords();
const artistRecordById = new Map<string, ArtistRecord>(ARTIST_RECORDS.map((a) => [a.id, a]));

function artistName(id: string): string {
  const record = artistRecordById.get(id);
  if (!record) throw new Error(`Unknown artist id "${id}" in library`);
  return record.name;
}

export function trackIdFor(artistId: string, title: string): string {
  return `${artistId}--${slugify(title)}`;
}

function buildTracks(): Track[] {
  return LIBRARY.tracks.map((t) => {
    const names = t.artistIds.map(artistName);
    const primary = t.artistIds[0];
    return {
      id: t.id,
      title: t.title,
      artistIds: t.artistIds,
      artist: names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}` : names[0],
      album: t.album,
      albumId: slugify(`${primary} ${t.album}`),
      year: t.year ?? 0,
      // The real length of the file (measured at import); the engine uses the media's own length once loaded.
      duration: Math.round(t.duration),
      // The file's/catalog's genres, else the primary artist's known genres (data/artists.ts).
      genres: (t.genres.length ? t.genres : (artistRecordById.get(primary)?.genres ?? [])).filter((g) => KNOWN_GENRES.has(g)) as Genre[],
      source: { kind: "file", url: mediaUrl(t.file) },
      ...(t.cover ? { cover: mediaUrl(t.cover) } : {}),
    } satisfies Track;
  });
}

export const TRACKS: Track[] = buildTracks();
export const TRACK_MAP = new Map(TRACKS.map((t) => [t.id, t]));

function buildAlbums(): Album[] {
  const albums = new Map<string, Album>();
  for (const track of TRACKS) {
    const existing = albums.get(track.albumId);
    if (existing) {
      existing.trackIds.push(track.id);
      if (track.year) existing.year = existing.year ? Math.min(existing.year, track.year) : track.year;
      continue;
    }
    const primary = artistRecordById.get(track.artistIds[0])!;
    albums.set(track.albumId, {
      id: track.albumId,
      title: track.album,
      artistId: primary.id,
      artist: primary.name,
      year: track.year,
      trackIds: [track.id],
      hue: (primary.hue + hashString(track.album) % 50) % 360,
    });
  }
  return [...albums.values()].sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
}

export const ALBUMS: Album[] = buildAlbums();
export const ALBUM_MAP = new Map(ALBUMS.map((a) => [a.id, a]));

function buildArtists(): Artist[] {
  return ARTIST_RECORDS.map((record) => {
    const trackIds = TRACKS.filter((t) => t.artistIds.includes(record.id)).map((t) => t.id);
    const albumIds = ALBUMS.filter((a) => a.artistId === record.id).map((a) => a.id);
    return { ...record, trackIds, albumIds };
  }).filter((a) => a.trackIds.length > 0);
}

export const ALL_ARTISTS: Artist[] = buildArtists();
export const ARTIST_MAP = new Map(ALL_ARTISTS.map((a) => [a.id, a]));

/** Artists with enough catalog depth to feature on the dashboard and artist index. */
export const FEATURED_ARTIST_IDS: string[] = (() => {
  const byDepth = [...ALL_ARTISTS].sort((a, b) => b.trackIds.length - a.trackIds.length).map((a) => a.id);
  const defaultArtist = LIBRARY.tracks.find((t) => t.id === LIBRARY.defaultTrackId)?.artistIds[0];
  return [...new Set([...(defaultArtist ? [defaultArtist] : []), ...byDepth])].filter((id) => ARTIST_MAP.has(id)).slice(0, 12);
})();

function buildPlaylists(): CuratedPlaylist[] {
  return PLAYLIST_DEFINITIONS.map((def) => ({
    id: def.id,
    title: def.title,
    tagline: def.tagline,
    description: def.description,
    palette: def.palette,
    trackIds: def.tracks.map((ref) => {
      const slash = ref.indexOf("/");
      const id = trackIdFor(ref.slice(0, slash), ref.slice(slash + 1));
      return id;
    }).filter((id) => TRACK_MAP.has(id)), // songs not in your library are simply left out
  })).filter((p) => p.trackIds.length >= 4);
}

export const PLAYLISTS: CuratedPlaylist[] = buildPlaylists();
export const PLAYLIST_MAP = new Map(PLAYLISTS.map((p) => [p.id, p]));

export const GENRES: Genre[] = [
  "R&B", "Contemporary R&B", "Alternative R&B", "Soul", "Pop", "Pop Rock", "Soft Rock", "Ballad", "Acoustic", "OPM", "Ambient",
];

/** The track AURA selects on first launch (data/library-config.json → defaultTrack). */
export const DEFAULT_TRACK_ID = LIBRARY.defaultTrackId && TRACK_MAP.has(LIBRARY.defaultTrackId) ? LIBRARY.defaultTrackId : null;

/** A stable order for the whole library, starting with the default track (Alice) when there is one. */
export const LIBRARY_ORDER: string[] = (() => {
  const rest = TRACKS.filter((t) => t.id !== DEFAULT_TRACK_ID)
    .map((t) => t.id)
    .sort((a, b) => hashString(a) - hashString(b));
  return DEFAULT_TRACK_ID ? [DEFAULT_TRACK_ID, ...rest] : rest;
})();

/** What AURA has selected on first launch: the default track, then the rest of the library. */
export const DEFAULT_CONTEXT = { type: "explore" as const, id: "library", label: "Your library", href: "/library" };

/** Any track AURA knows: the library, then remote (Audius) tracks seen on this device. */
export function getTrack(id: string): Track | undefined {
  return TRACK_MAP.get(id) ?? (id.startsWith("audius:") ? getRemoteTrack(id) : undefined);
}

export const hasTrack = (id: string) => TRACK_MAP.has(id) || (id.startsWith("audius:") && hasRemoteTrack(id));

export function getTracks(ids: readonly string[]): Track[] {
  const out: Track[] = [];
  for (const id of ids) {
    const t = TRACK_MAP.get(id);
    if (t) out.push(t);
  }
  return out;
}

/** Total *playable* length: full sources count in full, preview-only songs count as their preview. */
export function totalDuration(ids: readonly string[]): number {
  return getTracks(ids).reduce((sum, t) => sum + playableDuration(t), 0);
}

export function playlistArtists(ids: readonly string[], limit = 4): string[] {
  const counts = new Map<string, number>();
  for (const t of getTracks(ids)) for (const a of t.artistIds) counts.set(a, (counts.get(a) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => ARTIST_MAP.get(id)?.name ?? id);
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic "trending" ordering so server and client render identically. */
export const TRENDING_TRACK_IDS = [
  "arthur-nery--pagsamo", "giveon--heartbreak-anniversary", "lany--malibu-nights", "sza--snooze",
  "the-script--the-man-who-can-t-be-moved", "mariah-carey--we-belong-together", "daniel-caesar--get-you",
  "december-avenue--kung-di-rin-lang-ikaw", "harry-styles--as-it-was", "lewis-capaldi--someone-you-loved",
].filter((id) => TRACK_MAP.has(id)).concat(TRACKS.map((t) => t.id)).filter((id, i, all) => all.indexOf(id) === i).slice(0, 10);
