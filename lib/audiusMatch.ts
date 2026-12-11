/**
 * Strict matching of a song (catalog entry or Spotify import) to an Audius upload.
 *
 * Accepted only when ALL hold:
 *   - found by the song's exact ISRC, OR uploaded by the artist's own *verified* Audius account
 *     (name or handle equals the artist)
 *   - the exact song title, once neutral packaging like "(Official Audio)" is removed
 *   - no cover / remix / live / edit / instrumental / sped-up … marker the song itself doesn't have,
 *     and Audius doesn't flag it as a cover
 *   - length within 8 s or 4 % of the reference length
 *   - Audius reports it streamable and not gated
 * Search results alone are never treated as playable; the player still checks each stream on load.
 */
export interface AudiusCandidate {
  id: string;
  title: string;
  duration: number;
  isrc?: string | null;
  cover_original_song_title?: string | null;
  is_streamable?: boolean;
  is_stream_gated?: boolean;
  is_available?: boolean;
  is_delete?: boolean;
  user?: { name?: string; handle?: string; is_verified?: boolean };
}

export interface SongRef {
  title: string;
  artist: string;
  /** Reference length in seconds (album version). */
  duration: number;
  isrc?: string;
}

export type AudiusPick = { ok: true; candidate: AudiusCandidate; matchedBy: "isrc" | "verified-artist" } | { ok: false; reason: string };

export const normKey = (s: string | undefined | null) =>
  (s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const PACKAGING = /^(official( music)? (video|audio)|audio|hd|hq|remastered( \d{4})?|\d{4} remaster(ed)?|explicit|clean|radio edit|album version|single version)$/;
const WRONG = /\b(live|cover|remix|mix|karaoke|instrumental|acapella|a cappella|sped up|slowed|reverb|8d|nightcore|acoustic|demo|taylors version|edit|bootleg|flip|rework|vip|mashup|type beat|tribute|lofi|lo fi)\b/;

export const songTitle = (raw: string) => normKey(raw.replace(/[([]([^)\]]*)[)\]]/g, (m, q: string) => (PACKAGING.test(normKey(q)) ? " " : m)));
export const primaryArtist = (artist: string) => artist.split(/ & |, | feat\.? | ft\.? /i)[0].trim();

export function rejectReasons(c: AudiusCandidate, song: SongRef, byIsrc = false): string[] {
  const why: string[] = [];
  const artist = primaryArtist(song.artist);
  if (!byIsrc) {
    if (!c.user?.is_verified) why.push("uploader is not a verified account");
    const sameName = normKey(c.user?.name) === normKey(artist) || normKey(c.user?.handle).replace(/ /g, "") === normKey(artist).replace(/ /g, "");
    if (!sameName) why.push(`uploaded by ${c.user?.name ?? "someone else"}, not ${artist}`);
  }
  if (songTitle(c.title) !== normKey(song.title)) why.push(`different title "${c.title}"`);
  const marker = normKey(c.title).match(WRONG)?.[0];
  if (marker && !normKey(song.title).match(WRONG)) why.push(`${marker} version`);
  if (c.cover_original_song_title) why.push("marked as a cover");
  if (song.duration > 0 && Math.abs(c.duration - song.duration) > Math.max(8, song.duration * 0.04)) why.push(`length ${c.duration}s vs ${song.duration}s`);
  if (c.is_streamable === false || c.is_stream_gated || c.is_available === false || c.is_delete) why.push("not streamable");
  return why;
}

/** Pick the one acceptable upload, ISRC hits first. */
export function pickAudius(byIsrc: AudiusCandidate[], bySearch: AudiusCandidate[], song: SongRef): AudiusPick {
  for (const c of byIsrc) if (song.isrc && c.isrc && c.isrc.toUpperCase() === song.isrc.toUpperCase() && !rejectReasons(c, song, true).length) return { ok: true, candidate: c, matchedBy: "isrc" };
  const reasons: string[] = [];
  for (const c of bySearch) {
    const why = rejectReasons(c, song);
    if (!why.length) return { ok: true, candidate: c, matchedBy: "verified-artist" };
    reasons.push(`${c.user?.name ?? "?"} — ${c.title}: ${why[0]}`);
  }
  return { ok: false, reason: bySearch.length ? `no official upload (${reasons.slice(0, 2).join("; ")})` : "not found on Audius" };
}
