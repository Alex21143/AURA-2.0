import { toTrack } from "@/lib/audius/normalize";
import type { RemoteTrackDTO } from "@/lib/audius/types";
import type { Track } from "@/lib/types";

/**
 * Registry of remote (Audius) tracks the user has seen. Favorites, playlists, history and the queue
 * store only track ids, so the metadata for every remote id is kept here and persisted locally
 * (most-recently-used first, capped) so those ids still resolve after a reload.
 */
const KEY = "aura-remote-tracks-v1";
const CAP = 800;

let map: Map<string, RemoteTrackDTO> | null = null;
const tracks = new Map<string, Track>();
const listeners = new Set<() => void>();
let version = 0;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function load(): Map<string, RemoteTrackDTO> {
  if (map) return map;
  map = new Map();
  if (typeof window === "undefined") return map;
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as RemoteTrackDTO[]) : [];
    if (Array.isArray(list))
      for (const d of list) {
        if (!d || typeof d.id !== "string" || !d.id.startsWith("audius:")) continue;
        // Entries saved before 2.0's artwork route point at content nodes directly: route them same-origin.
        if (d.artworkUrl && !d.artworkUrl.startsWith("/")) d.artworkUrl = `/api/audius/art/track/${d.providerId}/480`;
        if (d.artworkLargeUrl && !d.artworkLargeUrl.startsWith("/")) d.artworkLargeUrl = `/api/audius/art/track/${d.providerId}/1000`;
        map.set(d.id, d);
      }
  } catch {
    /* corrupt or unavailable storage: start empty */
  }
  return map;
}

function scheduleSave() {
  if (typeof window === "undefined") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const list = [...load().values()].slice(-CAP);
      window.localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* quota: keep in memory only */
    }
  }, 400);
}

/** Add or refresh remote tracks; returns them as unified AURA tracks (in the given order). */
export function registerRemote(items: readonly RemoteTrackDTO[]): Track[] {
  const m = load();
  const out: Track[] = [];
  let changed = false;
  for (const d of items) {
    if (!d?.id?.startsWith("audius:")) continue;
    const prev = m.get(d.id);
    m.delete(d.id); // re-insert = most recent
    m.set(d.id, d);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(d)) {
      tracks.delete(d.id);
      changed = true;
    }
    out.push(getRemoteTrack(d.id)!);
  }
  while (m.size > CAP) m.delete(m.keys().next().value!);
  if (changed) {
    version++;
    listeners.forEach((l) => l());
  }
  scheduleSave();
  return out;
}

export function getRemoteTrack(id: string): Track | undefined {
  const cached = tracks.get(id);
  if (cached) return cached;
  const d = load().get(id);
  if (!d) return undefined;
  const t = toTrack(d);
  tracks.set(id, t);
  return t;
}

export const hasRemoteTrack = (id: string) => load().has(id);

/** Mark a remote track as not streamable (e.g. the stream endpoint refused it). */
export function markRemoteUnavailable(id: string, reason: RemoteTrackDTO["unavailableReason"] = "unavailable") {
  const d = load().get(id);
  if (!d) return;
  registerRemote([{ ...d, playable: false, unavailableReason: reason }]);
}

export function subscribeRemote(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const remoteVersion = () => version;

/** Drop the in-memory copy (the next lookup reloads from storage, like a fresh page). */
export function clearRemote() {
  map = null;
  tracks.clear();
  version++;
}
