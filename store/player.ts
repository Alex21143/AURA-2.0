"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PlayContext, RepeatMode } from "@/lib/types";
import { DEFAULT_CONTEXT, DEFAULT_TRACK_ID, LIBRARY_ORDER, getTrack, hasTrack } from "@/lib/catalog";
import { buildContinuation, deferRecent, shuffleArray, type TrackInfo } from "@/lib/queue";
import { auraStorage } from "@/store/storage";

/**
 * What the audio element is actually doing (as opposed to `playing`, which is the user's intent).
 * - idle: nothing loaded · loading: resolving/attaching a source · buffering: waiting for data
 * - ready: loaded and paused · playing: audio is advancing
 * - blocked: the browser rejected play() (autoplay policy) — needs a tap
 * - unavailable: no authorised source for this song · network-error: couldn't reach the source
 * - error: decode/media failure
 */
export type EngineStatus = "idle" | "loading" | "buffering" | "ready" | "playing" | "blocked" | "unavailable" | "network-error" | "error";

export const DEFAULT_VOLUME = 0.8;

export interface RecentEntry {
  id: string;
  at: number;
}

export interface PlayerState {
  /**
   * The single play order (see lib/queue.ts): history `[0, index)`, the current track at `index`,
   * then `manualCount` songs the listener queued by hand, then the context (and, once the context
   * runs out, continuation from the library).
   */
  queue: string[];
  /** The context's own (unshuffled) order, used when shuffle is switched off. */
  originalQueue: string[];
  index: number;
  /** How many songs right after the current one were added by hand ("Next in queue"). */
  manualCount: number;
  context: PlayContext | null;
  /** Keep playing similar songs from the library when the queue runs out (Spotify-style autoplay). */
  autoplay: boolean;

  /** User intent: should audio be playing? The engine reconciles the <audio> element to this. */
  playing: boolean;
  status: EngineStatus;
  error: string | null;
  /** Increments whenever the current track must (re)load from the start. */
  loadToken: number;
  /** Pending seek request consumed by the engine. */
  seekRequest: { time: number; token: number } | null;

  position: number;
  duration: number;
  /** Persisted resume point for the current track, written by the engine every few seconds. */
  resumeAt: number;
  /** True when the current source is a 30-second preview rather than a full track. */
  isPreview: boolean;

  volume: number;
  muted: boolean;
  /** False on platforms where JS can't set volume (iOS Safari): hardware buttons control it. */
  volumeSupported: boolean;
  shuffle: boolean;
  repeat: RepeatMode;

  favorites: string[];
  recent: RecentEntry[];
  /** Track ids that failed to resolve in this session (not persisted). */
  unavailable: Record<string, true>;

  // actions
  playTracks: (ids: string[], startIndex?: number, context?: PlayContext | null, opts?: { shuffle?: boolean }) => void;
  playTrack: (id: string, context?: PlayContext | null) => void;
  togglePlay: () => void;
  play: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  jumpTo: (index: number) => void;
  seek: (time: number) => void;
  seekBy: (delta: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setAutoplay: (v: boolean) => void;
  setRepeat: (mode: RepeatMode) => void;
  addToQueue: (ids: string[]) => void;
  playNext: (ids: string[]) => void;
  removeFromQueue: (queueIndex: number) => void;
  moveInQueue: (from: number, to: number) => void;
  reorderUpcoming: (ids: string[]) => void;
  clearQueue: () => void;
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  clearRecent: () => void;

  // engine callbacks
  handleEnded: () => void;
  setStatus: (status: EngineStatus, error?: string | null) => void;
  setProgress: (position: number, duration?: number) => void;
  setResumeAt: (t: number) => void;
  setIsPreview: (v: boolean) => void;
  markPlayed: (id: string) => void;
  markUnavailable: (id: string) => void;
}

const RECENT_LIMIT = 60;
const RESTART_THRESHOLD = 3; // seconds: "previous" restarts the track after this point

export { shuffleArray };
/** Long sessions keep at most this much history before the oldest entries are dropped. */
const MAX_HISTORY = 300;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const valid = (ids: string[]) => ids.filter((id) => hasTrack(id));

const trackInfo = (id: string): TrackInfo | undefined => {
  const t = getTrack(id);
  return t ? { artists: t.artistIds, genres: t.genres } : undefined;
};

/** Fields that make the engine load the track at `index` from the start and play it. */
const startLoad = (s: Pick<PlayerState, "loadToken">) => ({
  loadToken: s.loadToken + 1,
  playing: true,
  status: "loading" as EngineStatus,
  position: 0,
  duration: 0,
  resumeAt: 0,
  error: null,
});

/** Songs heard recently, oldest first: the persisted "recent" list, then this session's history. */
function playedSoFar(s: Pick<PlayerState, "recent" | "queue" | "index">): string[] {
  return [...s.recent.map((r) => r.id).reverse(), ...s.queue.slice(0, s.index + 1)];
}

/** The next songs to keep playing once the queue has run out (library continuation). */
function continuationFor(s: Pick<PlayerState, "recent" | "queue" | "index" | "unavailable" | "originalQueue">): string[] {
  const current = s.queue[s.index];
  const seeds = [current, ...s.originalQueue.slice(-12)].filter(Boolean) as string[];
  return buildContinuation({
    library: LIBRARY_ORDER.filter(hasTrack),
    played: playedSoFar(s),
    upcoming: s.queue.slice(s.index + 1),
    seeds,
    unavailable: new Set(Object.keys(s.unavailable)),
    info: trackInfo,
  });
}

/** Drop the oldest history so the persisted queue can't grow without bound. */
function trimHistory<T extends { queue: string[]; index: number }>(st: T): T {
  if (st.index <= MAX_HISTORY) return st;
  const cut = st.index - MAX_HISTORY;
  return { ...st, queue: st.queue.slice(cut), index: st.index - cut };
}

const recentSet = (s: Pick<PlayerState, "recent">, n = 12) => new Set(s.recent.slice(0, n).map((r) => r.id));

/**
 * On first launch (nothing saved, or nothing saved that still exists), AURA has the default track
 * (Alice — GDee, data/library-config.json) selected and ready, followed by the rest of the library.
 * It never autoplays: the first press of Play starts it. A song the listener picks is respected,
 * including after a reload.
 */
const DEFAULT_QUEUE = DEFAULT_TRACK_ID ? LIBRARY_ORDER : [];

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      queue: DEFAULT_QUEUE,
      originalQueue: DEFAULT_QUEUE,
      index: 0,
      manualCount: 0,
      context: DEFAULT_TRACK_ID ? DEFAULT_CONTEXT : null,
      autoplay: true,
      playing: false,
      status: "idle",
      error: null,
      loadToken: 0,
      seekRequest: null,
      position: 0,
      duration: 0,
      resumeAt: 0,
      isPreview: false,
      volume: DEFAULT_VOLUME,
      muted: false,
      volumeSupported: true,
      shuffle: false,
      repeat: "off",
      favorites: [],
      recent: [],
      unavailable: {},

      playTracks: (rawIds, startIndex = 0, context = null, opts) => {
        const ids = valid(rawIds);
        if (!ids.length) return;
        const s = get();
        const start = clamp(startIndex, 0, ids.length - 1);
        const shuffle = opts?.shuffle ?? s.shuffle;
        // Songs the listener queued by hand stay queued when a new context starts (as in Spotify).
        const manual = s.queue.slice(s.index + 1, s.index + 1 + s.manualCount);
        let head: string[];
        let rest: string[];
        if (shuffle) {
          // "Shuffle play" starts anywhere; clicking a specific track with shuffle on starts with that track.
          const pick = opts?.shuffle === true ? ids[Math.floor(Math.random() * ids.length)] : ids[start];
          const others = ids.slice();
          others.splice(others.indexOf(pick), 1);
          head = [pick];
          rest = deferRecent(shuffleArray(others), recentSet(s));
        } else {
          head = ids.slice(0, start + 1);
          rest = ids.slice(start + 1);
        }
        let queue = [...head, ...manual, ...rest];
        const index = head.length - 1;
        let originalQueue = ids;
        // A single song (a search result, a track link) has nothing after it: line up the library
        // straight away so Next always has somewhere to go. Longer contexts continue into the
        // library when they run out (next()), which also lets Repeat All loop them instead.
        if (s.autoplay && s.repeat !== "all" && ids.length === 1 && index === queue.length - 1) {
          const more = continuationFor({ ...s, queue, index, originalQueue });
          queue = [...queue, ...more];
          originalQueue = [...ids, ...more];
        }
        set({
          queue,
          originalQueue,
          index,
          manualCount: manual.length,
          context,
          shuffle,
          ...startLoad(s),
        });
      },

      playTrack: (id, context = null) => {
        const s = get();
        const current = s.queue[s.index];
        if (current === id) {
          // same track: toggle rather than restart
          set({ playing: !s.playing });
          return;
        }
        const inQueue = s.queue.indexOf(id, s.index + 1);
        if (inQueue >= 0 && !context) {
          get().jumpTo(inQueue);
          return;
        }
        // A single song: the library continues after it (playTracks lines that up).
        get().playTracks([id], 0, context ?? { type: "track", id, label: getTrack(id)?.title ?? "Track" });
      },

      togglePlay: () => {
        const s = get();
        if (!s.queue.length) return;
        set({ playing: !s.playing });
      },
      play: () => get().queue.length && set({ playing: true }),
      pause: () => set({ playing: false }),

      next: () => {
        const s = get();
        if (!s.queue.length) return;
        const playable = (id: string) => !s.unavailable[id];
        let queue = s.queue;
        let originalQueue = s.originalQueue;
        let context = s.context;
        let manualCount = s.manualCount;
        let target = queue.findIndex((id, i) => i > s.index && playable(id));
        if (target >= 0) {
          // Moving forward consumes any hand-queued songs that are passed or reached.
          manualCount = Math.max(0, manualCount - (target - s.index));
        } else if (s.repeat === "all") {
          target = queue.findIndex(playable);
          manualCount = 0;
        } else if (s.autoplay) {
          // The queue has run out: keep going with the library instead of stopping.
          const more = continuationFor(s);
          if (more.length) {
            target = queue.length;
            queue = [...queue, ...more];
            originalQueue = [...originalQueue, ...more];
            manualCount = 0;
            if (context?.type !== "explore" || context.id !== "library") context = DEFAULT_CONTEXT;
          }
        }
        if (target < 0) {
          // Nothing left to play (autoplay off, or every song failed): stop at the end of the last track.
          set({ playing: false, seekRequest: { time: 0, token: Date.now() }, position: 0 });
          return;
        }
        set({ ...trimHistory({ queue, index: target }), originalQueue, context, manualCount, ...startLoad(s) });
      },

      previous: () => {
        const s = get();
        if (!s.queue.length) return;
        const before = s.queue.slice(0, s.index).map((id, i) => (s.unavailable[id] ? -1 : i)).filter((i) => i >= 0);
        const back = before.length ? before[before.length - 1] : -1;
        if (s.position > RESTART_THRESHOLD || (back < 0 && s.repeat === "off")) {
          set({ seekRequest: { time: 0, token: Date.now() }, position: 0 });
          return;
        }
        const index = back >= 0 ? back : s.queue.length - 1;
        set({ index, ...startLoad(s) });
      },

      jumpTo: (index) => {
        const s = get();
        if (index < 0 || index >= s.queue.length) return;
        const manualCount = index > s.index ? Math.max(0, s.manualCount - (index - s.index)) : s.manualCount;
        set({ index, manualCount, ...startLoad(s) });
      },

      seek: (time) => {
        const s = get();
        const t = clamp(time, 0, s.duration || time);
        set({ seekRequest: { time: t, token: Date.now() + Math.random() }, position: t });
      },
      seekBy: (delta) => get().seek(get().position + delta),

      // Moving the volume above zero always unmutes; dragging to zero mutes.
      setVolume: (v) => {
        if (!Number.isFinite(v)) return;
        const volume = clamp(v, 0, 1);
        set({ volume, muted: volume <= 0 });
      },
      toggleMute: () => {
        const s = get();
        if (s.muted && s.volume <= 0.01) set({ muted: false, volume: 0.5 });
        else set({ muted: !s.muted });
      },

      // Shuffle only reorders what is still to come: the current song keeps playing, history stays
      // (so Previous works and played songs don't come round again), and hand-queued songs keep their place.
      toggleShuffle: () => {
        const s = get();
        if (!s.queue.length) {
          set({ shuffle: !s.shuffle });
          return;
        }
        const cut = s.index + 1 + s.manualCount;
        const head = s.queue.slice(0, cut);
        const rest = s.queue.slice(cut);
        if (!s.shuffle) {
          set({ shuffle: true, originalQueue: s.queue.slice(), queue: [...head, ...deferRecent(shuffleArray(rest), recentSet(s))] });
        } else {
          // Back to the context's order, continuing after the current song; the same songs stay queued.
          const original = s.originalQueue.length ? s.originalQueue : s.queue;
          const at = new Map<string, number>();
          original.forEach((id, i) => {
            if (!at.has(id)) at.set(id, i);
          });
          const pos = at.get(s.queue[s.index]) ?? -1;
          const rank = (id: string) => {
            const i = at.get(id);
            if (i === undefined) return Number.MAX_SAFE_INTEGER;
            return i > pos ? i - pos : i + original.length;
          };
          const ordered = rest.map((id, i) => ({ id, i })).sort((a, b) => rank(a.id) - rank(b.id) || a.i - b.i).map((x) => x.id);
          set({ shuffle: false, queue: [...head, ...ordered] });
        }
      },

      cycleRepeat: () => {
        const order: RepeatMode[] = ["off", "all", "one"];
        set({ repeat: order[(order.indexOf(get().repeat) + 1) % order.length] });
      },
      setRepeat: (mode) => set({ repeat: mode }),
      setAutoplay: (autoplay) => set({ autoplay }),

      // "Add to queue" goes to the end of the hand-queued songs, ahead of the context (as in Spotify).
      addToQueue: (raw) => {
        const ids = valid(raw);
        if (!ids.length) return;
        const s = get();
        if (!s.queue.length) {
          get().playTracks(ids, 0, { type: "queue", label: "Queue" }, { shuffle: false });
          return;
        }
        const queue = s.queue.slice();
        queue.splice(s.index + 1 + s.manualCount, 0, ...ids);
        set({ queue, manualCount: s.manualCount + ids.length });
      },

      // "Play next" goes straight after the current song.
      playNext: (raw) => {
        const ids = valid(raw);
        if (!ids.length) return;
        const s = get();
        if (!s.queue.length) {
          get().playTracks(ids, 0, { type: "queue", label: "Queue" }, { shuffle: false });
          return;
        }
        const queue = s.queue.slice();
        queue.splice(s.index + 1, 0, ...ids);
        set({ queue, manualCount: s.manualCount + ids.length });
      },

      removeFromQueue: (qi) => {
        const s = get();
        if (qi < 0 || qi >= s.queue.length) return;
        const removedId = s.queue[qi];
        const queue = s.queue.slice();
        queue.splice(qi, 1);
        const manualSlot = qi > s.index && qi <= s.index + s.manualCount;
        const original = s.originalQueue.slice();
        if (!manualSlot) {
          const oi = original.indexOf(removedId);
          if (oi >= 0) original.splice(oi, 1);
        }
        if (!queue.length) {
          set({ queue: [], originalQueue: [], index: 0, manualCount: 0, playing: false, status: "idle", position: 0, duration: 0, context: null });
          return;
        }
        if (qi < s.index) {
          set({ queue, originalQueue: original, index: s.index - 1 });
        } else if (qi === s.index) {
          const index = Math.min(s.index, queue.length - 1);
          const manualCount = s.manualCount > 0 && index === s.index ? s.manualCount - 1 : s.manualCount;
          set({ queue, originalQueue: original, index, manualCount, loadToken: s.loadToken + 1, position: 0, duration: 0, status: s.playing ? "loading" : "idle" });
        } else {
          set({ queue, originalQueue: original, manualCount: manualSlot ? s.manualCount - 1 : s.manualCount });
        }
      },

      moveInQueue: (from, to) => {
        const s = get();
        if (from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return;
        const queue = s.queue.slice();
        const [item] = queue.splice(from, 1);
        queue.splice(to, 0, item);
        let index = s.index;
        if (from === s.index) index = to;
        else if (from < s.index && to >= s.index) index -= 1;
        else if (from > s.index && to <= s.index) index += 1;
        // A song dragged into the hand-queued block joins it; one dragged out of it leaves it.
        let manualCount = s.manualCount;
        if (from !== s.index) {
          const wasManual = from > s.index && from <= s.index + s.manualCount;
          const others = s.manualCount - (wasManual ? 1 : 0);
          const inside = to > index && to <= index + others;
          const atEdge = to === index + others + 1;
          manualCount = others + (inside || (atEdge && wasManual) ? 1 : 0);
        }
        manualCount = clamp(manualCount, 0, Math.max(0, queue.length - 1 - index));
        set({ queue, index, manualCount, originalQueue: s.shuffle ? s.originalQueue : queue });
      },

      reorderUpcoming: (ids) => {
        const s = get();
        const head = s.queue.slice(0, s.index + 1);
        const queue = [...head, ...ids];
        set({ queue, manualCount: Math.min(s.manualCount, ids.length), originalQueue: s.shuffle ? s.originalQueue : queue });
      },

      clearQueue: () => {
        const s = get();
        if (!s.queue.length) return;
        const current = s.queue[s.index];
        set({ queue: [current], originalQueue: [current], index: 0, manualCount: 0 });
      },

      toggleFavorite: (id) => {
        if (!hasTrack(id)) return;
        const favs = get().favorites;
        set({ favorites: favs.includes(id) ? favs.filter((f) => f !== id) : [id, ...favs] });
      },
      isFavorite: (id) => get().favorites.includes(id),
      clearRecent: () => set({ recent: [] }),

      handleEnded: () => {
        const s = get();
        if (s.repeat === "one") {
          set({ loadToken: s.loadToken + 1, playing: true, position: 0, resumeAt: 0 });
          return;
        }
        // next() advances, loops (repeat all), continues from the library (autoplay), or stops.
        get().next();
      },
      setStatus: (status, error = null) => set({ status, error }),
      setProgress: (position, duration) =>
        set(duration !== undefined && Number.isFinite(duration) ? { position, duration } : { position }),
      setResumeAt: (t) => set({ resumeAt: t }),
      setIsPreview: (v) => set({ isPreview: v }),
      markPlayed: (id) => {
        const recent = get().recent.filter((r) => r.id !== id);
        set({ recent: [{ id, at: Date.now() }, ...recent].slice(0, RECENT_LIMIT) });
      },
      markUnavailable: (id) => set((s) => ({ unavailable: { ...s.unavailable, [id]: true } })),
    }),
    {
      name: "aura-player",
      version: 1,
      storage: auraStorage,
      skipHydration: true,
      partialize: (s) => ({
        queue: s.queue,
        originalQueue: s.originalQueue,
        index: s.index,
        manualCount: s.manualCount,
        context: s.context,
        autoplay: s.autoplay,
        resumeAt: s.resumeAt,
        volume: s.volume,
        muted: s.muted,
        shuffle: s.shuffle,
        repeat: s.repeat,
        favorites: s.favorites,
        recent: s.recent,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PlayerState>;
        const saved = valid(p.queue ?? []);
        // Nothing saved that still exists in the library: start from the default track again.
        const fresh = saved.length === 0;
        const queue = fresh ? current.queue : saved;
        return {
          ...current,
          ...p,
          queue,
          originalQueue: fresh ? current.originalQueue : valid(p.originalQueue ?? queue),
          index: fresh ? 0 : clamp(p.index ?? 0, 0, Math.max(0, queue.length - 1)),
          manualCount: fresh ? 0 : clamp(p.manualCount ?? 0, 0, Math.max(0, queue.length - 1 - clamp(p.index ?? 0, 0, Math.max(0, queue.length - 1)))),
          autoplay: p.autoplay !== false,
          context: fresh ? current.context : (p.context ?? null),
          resumeAt: fresh ? 0 : (p.resumeAt ?? 0),
          favorites: valid(p.favorites ?? []),
          recent: (p.recent ?? []).filter((r) => hasTrack(r.id)),
          position: fresh ? 0 : (p.resumeAt ?? 0),
          volume: typeof p.volume === "number" && Number.isFinite(p.volume) ? clamp(p.volume, 0, 1) : DEFAULT_VOLUME,
          muted: p.muted === true,
          playing: false,
        };
      },
    },
  ),
);

export const selectCurrentId = (s: PlayerState) => s.queue[s.index] as string | undefined;
