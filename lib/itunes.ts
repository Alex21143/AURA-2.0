/** Pure helpers for matching catalog tracks to iTunes Search API results (unit-tested). */

export interface ItunesResult {
  kind?: string;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  trackTimeMillis?: number;
}

import { matchAlbum } from "@/lib/albumMatch";

export const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/feat\..*$/g, " ")
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function score(r: ItunesResult, title: string, artist: string, album: string): number {
  if (!r.previewUrl || !r.trackName || !r.artistName) return -1;
  const t = norm(r.trackName);
  const a = norm(r.artistName);
  const wantT = norm(title);
  const wantA = norm(artist);
  let s = 0;
  if (t === wantT) s += 50;
  else if (t.startsWith(wantT) || wantT.startsWith(t)) s += 30;
  else if (t.includes(wantT)) s += 15;
  else return -1;
  if (a === wantA) s += 40;
  else if (a.includes(wantA) || wantA.includes(a)) s += 25;
  else return -1;
  if (album && r.collectionName && norm(r.collectionName) === norm(album)) s += 15;
  if (r.collectionName && /karaoke|tribute|cover|instrumental/i.test(r.collectionName)) s -= 40;
  if (/live|remix|acoustic version|instrumental/i.test(r.trackName) && !/live|remix|acoustic|instrumental/i.test(title)) s -= 10;
  return s;
}


export function pickBest(results: ItunesResult[], title: string, artist: string, album: string): ItunesResult | undefined {
  return results
    .map((r) => ({ r, s: score(r, title, artist, album) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)[0]?.r;
}

export function upscaleArtwork(url: string | undefined, size = 600): string | undefined {
  return url?.replace(/\/\d+x\d+(bb|-\d+)?\.(jpg|png|webp)$/, `/${size}x${size}bb.jpg`);
}

export interface ItunesAlbum {
  wrapperType?: string;
  collectionType?: string;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  collectionViewUrl?: string;
  trackCount?: number;
}

/** Normalises album titles so "Pagsamo - Single" ≈ "Pagsamo" and "÷ (Divide)" ≈ "÷ (Deluxe)". */
export const normAlbum = (s: string) =>
  norm(
    s
      .replace(/\s*-\s*(single|ep)\s*$/i, "")
      .replace(/\((deluxe|expanded|remaster(ed)?|anniversary|special|bonus|super deluxe)[^)]*\)/gi, " ")
      .replace(/\[(deluxe|expanded|remaster(ed)?)[^\]]*\]/gi, " "),
  );

/**
 * Finds the best Apple Music album for a catalog album (see lib/albumMatch.ts): same artist and
 * same title; an exact release wins over an edition (Deluxe, Remastered…), which wins over a
 * Various Artists soundtrack. Re-recordings, live/remix/karaoke versions and other titles are
 * never used, so "Fearless" can't show "Fearless (Taylor's Version)" and "÷" can't show "x".
 */
export function pickAlbum(results: ItunesAlbum[], albumTitle: string, artistName: string): ItunesAlbum | undefined {
  const rank = { exact: 3, edition: 2, soundtrack: 1 } as const;
  let best: { r: ItunesAlbum; s: number } | undefined;
  for (const r of results) {
    if (!r.collectionName || !r.artworkUrl100) continue;
    const m = matchAlbum(r, { artist: artistName, title: albumTitle });
    if (!m.ok) continue;
    const s = rank[m.kind];
    if (!best || s > best.s) best = { r, s };
  }
  return best?.r;
}

/** Storefront for iTunes lookups: ITUNES_COUNTRY if it is a valid 2-letter code, otherwise "US". */
export function itunesCountry(value = process.env.ITUNES_COUNTRY): string {
  const v = (value ?? "").trim();
  return /^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : "US";
}

/** Maps a failed upstream call to the status AURA returns: 429 passthrough, 504 timeout, else 502. */
export function upstreamStatus(err: unknown): 429 | 502 | 504 {
  const e = err as { status?: number; name?: string } | null;
  if (e?.status === 429) return 429;
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return 504;
  return 502;
}

/* ── Discography (Apple Music catalog, by Apple artist id) ─────────────────────────────── */

export interface ItunesArtistResult {
  wrapperType?: string;
  artistType?: string;
  artistName?: string;
  artistId?: number;
  primaryGenreName?: string;
}

export interface ItunesCollection extends ItunesAlbum {
  collectionId?: number;
  artistId?: number;
  releaseDate?: string;
  collectionExplicitness?: string;
  primaryGenreName?: string;
}

export type ReleaseType = "album" | "ep" | "single" | "compilation";

export interface Release {
  id: string; // apple collection id
  title: string;
  type: ReleaseType;
  year?: number;
  artworkUrl?: string;
  appleUrl?: string;
  trackCount?: number;
}

/**
 * The Apple artist whose name matches exactly (after normalising case/diacritics/punctuation).
 * Similar names ("Train" vs "Trains", "SZA" vs "Sza Sza") are rejected — no match is better than
 * the wrong artist's discography.
 */
export function pickArtist(results: ItunesArtistResult[], name: string): ItunesArtistResult | undefined {
  const want = norm(name);
  return results.find((r) => r.artistId && (r.wrapperType === "artist" || r.artistType === "Artist") && norm(r.artistName ?? "") === want);
}

export function releaseType(c: ItunesCollection): ReleaseType {
  const n = c.collectionName ?? "";
  if (/\s-\s*single$/i.test(n)) return "single";
  if (/\s-\s*ep$/i.test(n)) return "ep";
  if (c.collectionType && /compilation/i.test(c.collectionType)) return "compilation";
  return "album";
}

/** Clean, de-duplicated releases by this artist only (explicit/clean twins collapsed), newest first. */
export function toReleases(results: ItunesCollection[], artistId: number): Release[] {
  const seen = new Map<string, Release>();
  for (const c of results) {
    if (c.wrapperType !== "collection" || c.artistId !== artistId || !c.collectionName || !c.collectionId) continue;
    if (/karaoke|tribute|made famous|lullaby/i.test(c.collectionName)) continue;
    const type = releaseType(c);
    const title = c.collectionName.replace(/\s-\s*(single|ep)$/i, "").trim();
    const key = `${type}:${normAlbum(title)}`;
    const year = c.releaseDate ? new Date(c.releaseDate).getUTCFullYear() : undefined;
    const r: Release = { id: String(c.collectionId), title, type, year: year && year > 1900 ? year : undefined, artworkUrl: upscaleArtwork(c.artworkUrl100, 600), appleUrl: c.collectionViewUrl, trackCount: c.trackCount };
    // Apple often lists explicit and clean editions of the same release: keep the first.
    if (!seen.has(key)) seen.set(key, r);
  }
  return [...seen.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
}
