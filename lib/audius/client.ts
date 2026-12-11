"use client";

import { useCallback, useEffect, useState } from "react";
import type { Page, RemoteArtistDTO, RemotePlaylistDTO, RemoteTrackDTO } from "@/lib/audius/types";
import { registerRemote } from "@/lib/remoteTracks";

/** Browser-side access to AURA's /api/audius routes: in-memory cache, request de-duplication, typed errors. */

export type RemoteErrorKind = "network" | "rate-limited" | "not-found" | "unavailable";
export class RemoteError extends Error {
  constructor(public kind: RemoteErrorKind) {
    super(kind);
  }
}

const TTL = 5 * 60_000;
const cache = new Map<string, { t: number; v: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

async function getJSON<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.v as T;
  const pending = inflight.get(url);
  if (pending) return pending as Promise<T>;
  const p = (async () => {
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    } catch {
      throw new RemoteError("network");
    }
    if (res.status === 404) throw new RemoteError("not-found");
    if (res.status === 429) throw new RemoteError("rate-limited");
    if (!res.ok) throw new RemoteError(res.status >= 500 ? "unavailable" : "network");
    const v = (await res.json()) as T;
    cache.set(url, { t: Date.now(), v });
    if (cache.size > 120) cache.delete(cache.keys().next().value!);
    return v;
  })().finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p as Promise<T>;
}

export interface TrackPage extends Page<RemoteTrackDTO> {
  trackIds: string[];
}

const withIds = (page: Page<RemoteTrackDTO>): TrackPage => ({ ...page, trackIds: registerRemote(page.items).map((t) => t.id) });

export async function fetchShelf(id: string, offset = 0, limit = 18): Promise<TrackPage & { shelf: { title: string; source: string } }> {
  const data = await getJSON<Page<RemoteTrackDTO> & { shelf: { title: string; source: string } }>(`/api/audius/shelf/${encodeURIComponent(id)}?offset=${offset}&limit=${limit}`);
  return { ...withIds(data), shelf: data.shelf };
}

export async function searchTracks(q: string, offset = 0, limit = 20): Promise<TrackPage> {
  return withIds(await getJSON<Page<RemoteTrackDTO>>(`/api/audius/search?type=tracks&q=${encodeURIComponent(q)}&offset=${offset}&limit=${limit}`));
}
export const searchArtists = (q: string, limit = 12) => getJSON<Page<RemoteArtistDTO>>(`/api/audius/search?type=users&q=${encodeURIComponent(q)}&limit=${limit}`);
export const searchPlaylists = (q: string, limit = 12) => getJSON<Page<RemotePlaylistDTO>>(`/api/audius/search?type=playlists&q=${encodeURIComponent(q)}&limit=${limit}`);

export async function fetchArtist(id: string, offset = 0, limit = 30) {
  const data = await getJSON<{ artist: RemoteArtistDTO; tracks: Page<RemoteTrackDTO> }>(`/api/audius/users/${encodeURIComponent(id)}?offset=${offset}&limit=${limit}`);
  return { artist: data.artist, tracks: withIds(data.tracks) };
}

export async function fetchPlaylist(id: string) {
  const data = await getJSON<{ playlist: RemotePlaylistDTO; tracks: RemoteTrackDTO[] }>(`/api/audius/playlists/${encodeURIComponent(id)}`);
  return { playlist: data.playlist, trackIds: registerRemote(data.tracks).map((t) => t.id) };
}

export type Remote<T> = { status: "idle" } | { status: "loading" } | { status: "ready"; data: T } | { status: "error"; error: RemoteErrorKind };

/** Small data hook: loading / ready / error with retry. `key` null = don't fetch. */
export function useRemote<T>(key: string | null, load: () => Promise<T>): Remote<T> & { retry: () => void } {
  const [state, setState] = useState<Remote<T>>({ status: key ? "loading" : "idle" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reflect a new request immediately
    setState({ status: "loading" });
    load().then(
      (data) => live && setState({ status: "ready", data }),
      (err: unknown) => live && setState({ status: "error", error: err instanceof RemoteError ? err.kind : "network" }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` identifies the request
  }, [key, attempt]);
  const retry = useCallback(() => {
    if (key) for (const k of cache.keys()) if (k.includes(key)) cache.delete(k);
    setAttempt((a) => a + 1);
  }, [key]);
  return { ...state, retry };
}

export const remoteErrorText: Record<RemoteErrorKind, string> = {
  network: "Couldn't reach Audius. Check your connection.",
  "rate-limited": "Audius is busy right now. Try again in a moment.",
  "not-found": "Not found on Audius.",
  unavailable: "Audius is unavailable right now.",
};

export async function fetchArtistCollections(id: string): Promise<{ albums: RemotePlaylistDTO[]; playlists: RemotePlaylistDTO[] }> {
  const d = await getJSON<{ albums?: RemotePlaylistDTO[]; playlists?: RemotePlaylistDTO[] }>(`/api/audius/users/${encodeURIComponent(id)}/collections`);
  return { albums: Array.isArray(d?.albums) ? d.albums : [], playlists: Array.isArray(d?.playlists) ? d.playlists : [] };
}

export interface AppleRelease {
  id: string;
  title: string;
  type: "album" | "ep" | "single" | "compilation";
  year?: number;
  artworkUrl?: string;
  appleUrl?: string;
  trackCount?: number;
  catalogAlbumId?: string;
}
export async function fetchDiscography(artistId: string): Promise<{ releases: AppleRelease[]; matched: boolean }> {
  const d = await getJSON<{ releases?: AppleRelease[]; matched?: boolean }>(`/api/artwork/discography?artist=${encodeURIComponent(artistId)}`);
  return { releases: Array.isArray(d?.releases) ? d.releases : [], matched: !!d?.matched };
}
