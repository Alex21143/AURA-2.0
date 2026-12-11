/**
 * Pure helpers for AURA's continuous-playback queue (no React, no store, no catalog import:
 * everything they need is passed in, so they are easy to test).
 *
 * The player store (store/player.ts) is the single source of truth. Its `queue` is one list in
 * play order, split by `index` and `manualCount` into:
 *
 *   queue[0 .. index-1]                      history: already played this session (Previous walks back here)
 *   queue[index]                             the current track
 *   queue[index+1 .. index+manualCount]      "Next in queue": songs the listener added by hand
 *   queue[index+manualCount+1 .. end]        "Next from <context>": the album/playlist/artist/search…,
 *                                            then library continuation once the context runs out
 *
 * `context` says where playback started, and `originalQueue` keeps the context's own order so
 * shuffle can be switched off again.
 */

export interface TrackInfo {
  artists: readonly string[];
  genres: readonly string[];
}

export type Random = () => number;

export function shuffleArray<T>(input: readonly T[], random: Random = Math.random): T[] {
  const arr = input.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Reorders a list so the same artist doesn't play twice in a row where that can be avoided
 * (greedy: take the next item whose artist differs from the previous one, looking a few ahead).
 */
export function spreadArtists(ids: readonly string[], info: (id: string) => TrackInfo | undefined, lookahead = 8): string[] {
  const pool = ids.slice();
  const out: string[] = [];
  let prev: readonly string[] = [];
  while (pool.length) {
    let pick = 0;
    for (let k = 0; k < Math.min(lookahead, pool.length); k++) {
      const a = info(pool[k])?.artists ?? [];
      if (!a.some((x) => prev.includes(x))) {
        pick = k;
        break;
      }
    }
    const [id] = pool.splice(pick, 1);
    out.push(id);
    prev = info(id)?.artists ?? [];
  }
  return out;
}

/**
 * Moves songs that were played recently to the back of a shuffled list (keeping their relative
 * order), so a new shuffle doesn't open with something the listener just heard.
 */
export function deferRecent(ids: readonly string[], recent: ReadonlySet<string>): string[] {
  const fresh = ids.filter((id) => !recent.has(id));
  if (!fresh.length) return ids.slice();
  return [...fresh, ...ids.filter((id) => recent.has(id))];
}

export interface ContinuationInput {
  /** Every playable track id in the library (the continuation source). */
  library: readonly string[];
  /** Songs played so far this session, oldest first (queue history plus the current track). */
  played: readonly string[];
  /** Songs already waiting in the upcoming queue: never duplicated. */
  upcoming: readonly string[];
  /** Songs that set the mood: the current track and its context. Related songs come first. */
  seeds: readonly string[];
  /** Songs that failed this session. */
  unavailable: ReadonlySet<string>;
  info: (id: string) => TrackInfo | undefined;
  random?: Random;
}

/**
 * The songs to keep playing once the listener's context (one search result, an album, a playlist…)
 * runs out — Spotify-style continuous playback drawn from the whole library.
 *
 * - Nothing already waiting in the queue is added again.
 * - Songs not yet played this session come first; only when the whole library has been heard does
 *   a fresh pass begin, and even then the most recently played songs go to the back of it.
 * - Songs that share an artist or a genre with the seeds lead, shuffled, then everything else,
 *   shuffled; the same artist is kept from playing twice in a row where possible.
 */
export function buildContinuation(input: ContinuationInput): string[] {
  const random = input.random ?? Math.random;
  const waiting = new Set(input.upcoming);
  const playedSet = new Set(input.played);
  const candidates = input.library.filter((id) => !waiting.has(id) && !input.unavailable.has(id));
  if (!candidates.length) return [];

  let pool = candidates.filter((id) => !playedSet.has(id));
  let recentlyHeard = new Set<string>();
  if (!pool.length) {
    // Everything has been played: start a new pass, but not with what was just heard.
    pool = candidates;
    const keep = Math.min(Math.floor(pool.length / 2), 30);
    recentlyHeard = new Set(input.played.slice(-Math.max(1, keep)));
  }

  const seedArtists = new Set<string>();
  const seedGenres = new Set<string>();
  for (const id of input.seeds) {
    const t = input.info(id);
    t?.artists.forEach((a) => seedArtists.add(a));
    t?.genres.forEach((g) => seedGenres.add(g));
  }
  const related = (id: string) => {
    const t = input.info(id);
    if (!t) return false;
    return t.artists.some((a) => seedArtists.has(a)) || t.genres.some((g) => seedGenres.has(g));
  };

  const near = shuffleArray(pool.filter(related), random);
  const far = shuffleArray(pool.filter((id) => !related(id)), random);
  const ordered = deferRecent([...spreadArtists(near, input.info), ...spreadArtists(far, input.info)], recentlyHeard);
  return ordered;
}
