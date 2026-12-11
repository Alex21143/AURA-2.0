"use client";

import { downsizeCommonsThumb } from "@/lib/wikimedia";
import { localArtistImage, pinnedAlbumArtwork } from "@/lib/localImages";
import { resolveArtwork, resolveStatic, type StaticSources } from "@/lib/artwork/resolver";
import { runtimeArtworkEnabled } from "@/lib/artwork/config";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ARTWORK_OVERRIDES, type ArtworkRecord } from "@/data/artwork";
import { ALBUM_MAP } from "@/lib/catalog";
import { useSettings } from "@/store/settings";
import { LIBRARY, slugify } from "@/lib/catalog";
import { mediaUrl } from "@/lib/media";

/**
 * Client-side registry for real imagery (official album covers + licensed artist photos).
 * - Overrides from data/artwork.ts win.
 * - Lookups are lazy (only for artwork that scrolls into view), de-duplicated, rate-limited
 *   (max 2 in flight) and cached in localStorage (hits 7 days, misses 1 day).
 * - Album covers are fetched per artist, so one request covers that artist's whole discography.
 */

const KEY = "aura-imagery-v1";
const HIT_TTL = 7 * 24 * 3600e3;
const MISS_TTL = 24 * 3600e3;

type Entry = { v: ArtworkRecord | null; t: number };
interface Cache {
  album: Record<string, Entry>;
  artist: Record<string, Entry>;
}

let cache: Cache | null = null;
let version = 0;
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<void>>();
const queue: Array<() => Promise<void>> = [];
let active = 0;
// Back-off for transient failures (rate limits, offline): skip keys briefly; pause after repeated failures.
const retryAfter = new Map<string, number>();
let failures = 0;
let pausedUntil = 0;
function transientFailure(key: string) {
  failures++;
  retryAfter.set(key, Date.now() + 60_000);
  if (failures >= 3) pausedUntil = Date.now() + 120_000;
}
function blocked(key: string) {
  const now = Date.now();
  return now < pausedUntil || now < (retryAfter.get(key) ?? 0);
}

const overridesAlbum = new Map(ARTWORK_OVERRIDES.filter((o) => o.albumId && o.albumArtworkUrl).map((o) => [o.albumId!, o]));
const overridesArtist = new Map(ARTWORK_OVERRIDES.filter((o) => o.artistId && o.artistPortraitUrl).map((o) => [o.artistId!, o]));

function load(): Cache {
  if (cache) return cache;
  cache = { album: {}, artist: {} };
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    if (raw) cache = { album: {}, artist: {}, ...(JSON.parse(raw) as Partial<Cache>) };
  } catch {
    /* ignore */
  }
  return cache;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(cache));
    } catch {
      /* quota */
    }
  }, 400);
}

function emit() {
  version++;
  listeners.forEach((l) => l());
}

function fresh(e: Entry | undefined): e is Entry {
  return !!e && Date.now() - e.t < (e.v ? HIT_TTL : MISS_TTL);
}

function pump() {
  while (active < 2 && queue.length) {
    const job = queue.shift()!;
    active++;
    job().finally(() => {
      active--;
      pump();
    });
  }
}

function schedule(key: string, job: () => Promise<void>): Promise<void> {
  if (blocked(key)) return Promise.resolve();
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = new Promise<void>((resolve) => {
    queue.push(() => job().finally(resolve));
    pump();
  }).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/**
 * Artwork from your own music library (cover art embedded in the files or set in
 * data/library-config.json, and artist.jpg in an artist's folder). It wins over everything else.
 */
const LIBRARY_ALBUM_COVERS = new Map<string, string>();
for (const t of LIBRARY.tracks) {
  const albumId = slugify(`${t.artistIds[0]} ${t.album}`);
  if (t.cover && !LIBRARY_ALBUM_COVERS.has(albumId)) LIBRARY_ALBUM_COVERS.set(albumId, mediaUrl(t.cover));
}
function libraryAlbum(albumId: string): ArtworkRecord | undefined {
  const url = LIBRARY_ALBUM_COVERS.get(albumId);
  return url ? { albumId, albumArtworkUrl: url, source: "override", attribution: "Artwork from your music library", fallbackArtwork: "generated" } : undefined;
}
function libraryArtist(artistId: string): ArtworkRecord | undefined {
  const rel = LIBRARY.artistImages[artistId];
  return rel ? { artistId, artistPortraitUrl: mediaUrl(rel), source: "override", attribution: "Photo from your music library", fallbackArtwork: "generated" } : undefined;
}

/** A cover pinned in data/album-artwork.json (exact Apple catalog match, provider-hosted). */
function pinnedRecord(albumId: string): ArtworkRecord | undefined {
  const p = pinnedAlbumArtwork(albumId);
  if (!p) return undefined;
  if (p.origin === "manual") return { albumId, albumArtworkUrl: p.url, source: "override", attribution: p.creator ? `Artwork: ${p.creator}` : "Official artwork", attributionUrl: p.sourceUrl, license: p.license, fallbackArtwork: "generated" };
  return { albumId, albumArtworkUrl: p.url, source: "apple-music", attribution: "Artwork via Apple Music", attributionUrl: p.storeUrl, fallbackArtwork: "generated" };
}

/** A photo bundled by scripts/fetch-artist-images.ts (verified Commons file). */
function bundledArtist(artistId: string): ArtworkRecord | undefined {
  const local = localArtistImage(artistId);
  if (!local) return undefined;
  return { artistId, artistPortraitUrl: local.file, source: "wikimedia-commons", attribution: local.attribution, attributionUrl: local.sourceUrl, license: local.license, licenseUrl: local.licenseUrl, fallbackArtwork: "generated" };
}

/** Everything that resolves without a network request (see lib/artwork/resolver.ts). */
const STATIC: StaticSources = {
  override: (kind, id) => (kind === "album" ? overridesAlbum.get(id) : overridesArtist.get(id)),
  bundled: (kind, id) => (kind === "album" ? (libraryAlbum(id) ?? pinnedRecord(id)) : (libraryArtist(id) ?? bundledArtist(id))),
};

/** Cached runtime lookup: undefined = not looked up yet (or server render). */
function runtimeCached(kind: "album" | "artist", id: string): ArtworkRecord | null | undefined {
  if (typeof window === "undefined") return undefined;
  const e = load()[kind][id];
  return fresh(e) ? e.v : undefined;
}

export const albumRuntimeEnabled = () => runtimeArtworkEnabled("apple");
export const artistRuntimeEnabled = () => runtimeArtworkEnabled("wikimedia");

export function getAlbumArtwork(albumId: string): ArtworkRecord | null | undefined {
  return resolveArtwork("album", albumId, STATIC, { enabled: albumRuntimeEnabled(), cached: runtimeCached("album", albumId) })?.record;
}

export function getArtistPortrait(artistId: string): ArtworkRecord | null | undefined {
  return resolveArtwork("artist", artistId, STATIC, { enabled: artistRuntimeEnabled(), cached: runtimeCached("artist", artistId) })?.record;
}

const hasStatic = (kind: "album" | "artist", id: string) => !!resolveStatic(kind, id, STATIC);

/** Used by the preview resolver: a track's preview lookup also yields its album's cover. */
export function rememberAlbumArtwork(albumId: string, url: string, storeUrl?: string) {
  if (!albumRuntimeEnabled()) return; // Apple artwork disabled: previews still play, covers aren't kept
  const c = load();
  if (fresh(c.album[albumId]) && c.album[albumId].v) return;
  c.album[albumId] = {
    v: { albumId, albumArtworkUrl: url, source: "apple-music", attribution: "Artwork via Apple Music", attributionUrl: storeUrl, fallbackArtwork: "generated" },
    t: Date.now(),
  };
  persist();
  emit();
}

export function requestAlbumArtwork(albumId: string): Promise<void> {
  if (!albumRuntimeEnabled() || getAlbumArtwork(albumId) !== undefined) return Promise.resolve();
  const album = ALBUM_MAP.get(albumId);
  if (!album || album.artistId === "aura-studio") return Promise.resolve();
  const artistId = album.artistId;
  return schedule(`albums:${artistId}`, async () => {
    try {
      const res = await fetch(`/api/artwork/albums?artist=${encodeURIComponent(artistId)}`);
      const c = load();
      const now = Date.now();
      if (res.ok) {
        const data = (await res.json()) as { albums: Record<string, ArtworkRecord | null> };
        // Albums the service had no answer for are cached as misses too.
        for (const a of ALBUM_MAP.values()) if (a.artistId === artistId && !(a.id in data.albums) && !c.album[a.id]?.v) c.album[a.id] = { v: null, t: now };
        for (const [id, rec] of Object.entries(data.albums)) {
          // Never replace a known hit with a miss (e.g. a preview already supplied the cover).
          if (!rec && c.album[id]?.v) continue;
          c.album[id] = { v: rec, t: now };
        }
      } else if (res.status === 404) {
        for (const a of ALBUM_MAP.values()) if (a.artistId === artistId && !c.album[a.id]?.v) c.album[a.id] = { v: null, t: now };
      } else {
        transientFailure(`albums:${artistId}`); // 429/502: don't cache, retry later
        return;
      }
      failures = 0;
      persist();
      emit();
    } catch {
      transientFailure(`albums:${artistId}`);
    }
  });
}

export function requestArtistPortrait(artistId: string): Promise<void> {
  if (!artistRuntimeEnabled() || getArtistPortrait(artistId) !== undefined || artistId === "aura-studio") return Promise.resolve();
  return schedule(`artist:${artistId}`, async () => {
    try {
      const res = await fetch(`/api/artwork/artist?artist=${encodeURIComponent(artistId)}`);
      if (res.ok || res.status === 404) {
        failures = 0;
        const body = res.ok ? ((await res.json()) as ArtworkRecord & { found?: false }) : null;
        load().artist[artistId] = { v: body && body.artistPortraitUrl ? body : null, t: Date.now() };
        persist();
        emit();
      } else transientFailure(`artist:${artistId}`);
    } catch {
      transientFailure(`artist:${artistId}`);
    }
  });
}

export function subscribeImagery(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function useImageryVersion() {
  return useSyncExternalStore(
    subscribeImagery,
    () => version,
    () => 0,
  );
}

/** Lazily flips to true the first time the element comes within ~300px of the viewport. */
export function useInView<T extends Element>(eager = false) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(eager);
  useEffect(() => {
    if (seen || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- environments without IntersectionObserver load immediately
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return { ref, seen };
}

export function useAlbumArtwork(albumId: string | undefined, enabled = true): ArtworkRecord | null | undefined {
  const allowed = useSettings((s) => s.officialArtwork);
  useImageryVersion();
  // Remote (Audius) tracks carry their own artwork; never look them up on Apple.
  const remote = !!albumId?.startsWith("audius:");
  const known = !!albumId && hasStatic("album", albumId);
  useEffect(() => {
    if (albumId && enabled && allowed && !remote && !known) void requestAlbumArtwork(albumId);
  }, [albumId, enabled, allowed, remote, known]);
  if (!albumId || !allowed || remote) return null;
  return getAlbumArtwork(albumId);
}

export function useArtistPortrait(artistId: string | undefined, enabled = true): ArtworkRecord | null | undefined {
  const allowed = useSettings((s) => s.officialArtwork);
  useImageryVersion();
  const known = !!artistId && hasStatic("artist", artistId);
  useEffect(() => {
    if (artistId && enabled && allowed && !known) void requestArtistPortrait(artistId);
  }, [artistId, enabled, allowed, known]);
  if (!artistId || !allowed) return null;
  return getArtistPortrait(artistId);
}

/**
 * Request an appropriately sized variant of a known image URL.
 *  - Apple (mzstatic) renders any NxNbb size on demand.
 *  - Wikimedia serves only standard thumbnail widths, and never larger than the original, so a
 *    Commons URL is only ever *downsized* to a standard step (see lib/wikimedia.ts).
 */
export function sizedImage(url: string, px: number): string {
  const target = px <= 120 ? 160 : px <= 320 ? 400 : 600;
  if (/mzstatic\.com/.test(url)) return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, `/${target}x${target}bb.jpg`);
  if (/upload\.wikimedia\.org\//.test(url)) return downsizeCommonsThumb(url, px);
  return url;
}
