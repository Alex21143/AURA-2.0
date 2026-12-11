"use client";

import type { Track } from "@/lib/types";
import { rememberAlbumArtwork } from "@/lib/imagery";
import { audiusMatchFor, playbackFor } from "@/lib/playback";

export interface ResolvedSource {
  url: string;
  isPreview: boolean;
  artworkUrl?: string;
  externalUrl?: string;
  /** Set when the track plays in YouTube's official embedded player (components/engine/YouTubeEngine). */
  youtubeId?: string;
}

export type ResolveFailure = "unavailable" | "network" | "rate-limited";

export class ResolveError extends Error {
  constructor(public reason: ResolveFailure) {
    super(reason);
  }
}

const CACHE_KEY = "aura-preview-cache-v1";
const TTL = 1000 * 60 * 60 * 24 * 3; // Apple preview URLs are stable; refresh every few days

type CacheEntry = { v: ResolvedSource | null; t: number };
let cache: Record<string, CacheEntry> | null = null;
const inflight = new Map<string, Promise<ResolvedSource>>();
const listeners = new Set<() => void>();

function load(): Record<string, CacheEntry> {
  if (cache) return cache;
  cache = {};
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (raw) cache = JSON.parse(raw) as Record<string, CacheEntry>;
  } catch {
    /* storage unavailable */
  }
  return cache;
}

function save() {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* ignore quota errors */
  }
}

export function subscribeResolved(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Synchronous cache lookup (used for artwork and for instant playback on repeat plays). */
/** A verified full-length YouTube upload (data/playback-sources.json) wins over Apple's preview. */
function youtubeSource(track: Track): ResolvedSource | undefined {
  const pb = playbackFor(track);
  if (pb.kind !== "full" || pb.provider !== "youtube") return undefined;
  const id = pb.youtube.videoId;
  return { url: `youtube:${id}`, isPreview: false, youtubeId: id, externalUrl: `https://www.youtube.com/watch?v=${id}` };
}

/** A catalog song matched to the artist's own verified Audius upload streams in full from Audius. */
function matchedAudiusSource(track: Track): ResolvedSource | undefined {
  if (track.source.kind !== "preview") return undefined;
  const m = audiusMatchFor(track.id);
  return m ? { url: `/api/audius/stream/${encodeURIComponent(m.audiusId)}`, isPreview: false, externalUrl: `https://audius.co/${m.handle}` } : undefined;
}

export function peekResolved(track: Track): ResolvedSource | null | undefined {
  const au = matchedAudiusSource(track);
  if (au) return au;
  const yt = youtubeSource(track);
  if (yt) return yt;
  if (playbackFor(track).kind === "unavailable") return null;
  if (track.source.kind === "file") return { url: track.source.url, isPreview: false };
  if (track.source.kind === "audius") return audiusSource(track);
  if (typeof window === "undefined") return undefined;
  const entry = load()[track.id];
  if (!entry || Date.now() - entry.t > TTL) return undefined;
  return entry.v;
}

/**
 * Full-length Audius stream. The same-origin route checks the track is publicly streamable and
 * redirects to Audius; nothing is proxied or cached. Unstreamable tracks are refused up front.
 */
function audiusSource(track: Track): ResolvedSource | null {
  if (track.source.kind !== "audius" || track.remote?.unavailable) return null;
  return { url: `/api/audius/stream/${encodeURIComponent(track.source.id)}`, isPreview: false, externalUrl: track.remote?.permalink };
}

export function resolveSource(track: Track): Promise<ResolvedSource> {
  const au = matchedAudiusSource(track);
  if (au) return Promise.resolve(au);
  const yt = youtubeSource(track);
  if (yt) return Promise.resolve(yt);
  // No full-length source and previews are off: never fall back to a preview silently.
  if (playbackFor(track).kind === "unavailable") return Promise.reject(new ResolveError("unavailable"));
  if (track.source.kind === "file") return Promise.resolve({ url: track.source.url, isPreview: false });
  if (track.source.kind === "audius") {
    const s = audiusSource(track);
    return s ? Promise.resolve(s) : Promise.reject(new ResolveError("unavailable"));
  }
  const cached = peekResolved(track);
  if (cached) return Promise.resolve(cached);
  if (cached === null) return Promise.reject(new ResolveError("unavailable"));
  const existing = inflight.get(track.id);
  if (existing) return existing;

  const params = new URLSearchParams({ title: track.title, artist: track.artist.split(/,| & /)[0], album: track.album });
  const promise = fetch(`/api/preview?${params}`)
    .then(async (res) => {
      if (res.status === 404) {
        load()[track.id] = { v: null, t: Date.now() };
        save();
        throw new ResolveError("unavailable");
      }
      if (res.status === 429) throw new ResolveError("rate-limited");
      if (!res.ok) throw new ResolveError("network");
      const data = (await res.json()) as { previewUrl: string | null; artworkUrl?: string; trackViewUrl?: string };
      if (!data.previewUrl) {
        load()[track.id] = { v: null, t: Date.now() };
        save();
        throw new ResolveError("unavailable");
      }
      const resolved: ResolvedSource = {
        url: data.previewUrl,
        isPreview: true,
        artworkUrl: data.artworkUrl,
        externalUrl: data.trackViewUrl,
      };
      load()[track.id] = { v: resolved, t: Date.now() };
      save();
      if (resolved.artworkUrl) rememberAlbumArtwork(track.albumId, resolved.artworkUrl);
      listeners.forEach((l) => l());
      return resolved;
    })
    .catch((err: unknown) => {
      if (err instanceof ResolveError) throw err;
      throw new ResolveError("network");
    })
    .finally(() => inflight.delete(track.id));
  inflight.set(track.id, promise);
  return promise;
}
