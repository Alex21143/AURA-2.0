"use client";

import { useEffect } from "react";
import { getTrack } from "@/lib/catalog";
import { peekResolved, subscribeResolved } from "@/lib/preview";
import { usePlayer } from "@/store/player";
import { generatedArtworkDataUrl } from "@/lib/artwork";

/**
 * Bridges the player store to the Media Session API so lock screens, notification
 * shades, hardware media keys and smart watches show metadata and can control playback.
 * Feature-detected: silently does nothing where the API is unsupported.
 */
export function MediaSessionBridge() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const store = usePlayer;

    let lastMetaKey = "";
    const updateMetadata = () => {
      const s = store.getState();
      const id = s.queue[s.index];
      const track = id ? getTrack(id) : undefined;
      if (!track) {
        if (lastMetaKey) ms.metadata = null;
        lastMetaKey = "";
        return;
      }
      const resolved = peekResolved(track);
      const art = resolved?.artworkUrl;
      const key = `${track.id}|${art ?? ""}`;
      if (key === lastMetaKey) return;
      lastMetaKey = key;
      const fallback = generatedArtworkDataUrl(track.albumId, 512);
      try {
        ms.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album,
          artwork: art
            ? [
                { src: art.replace("600x600", "256x256"), sizes: "256x256", type: "image/jpeg" },
                { src: art, sizes: "600x600", type: "image/jpeg" },
              ]
            : fallback
              ? [{ src: fallback, sizes: "512x512", type: "image/png" }]
              : [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }],
        });
      } catch {
        /* MediaMetadata unsupported */
      }
    };

    let lastPositionUpdate = 0;
    const updatePosition = (force = false) => {
      const s = store.getState();
      const now = Date.now();
      if (!force && now - lastPositionUpdate < 1000) return;
      lastPositionUpdate = now;
      if (!("setPositionState" in ms) || !s.duration || !Number.isFinite(s.duration)) return;
      try {
        ms.setPositionState({ duration: s.duration, playbackRate: 1, position: Math.min(s.position, s.duration) });
      } catch {
        /* invalid state during track change */
      }
    };

    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* action not supported by this browser */
      }
    };
    set("play", () => store.getState().play());
    set("pause", () => store.getState().pause());
    set("stop", () => store.getState().pause());
    set("previoustrack", () => store.getState().previous());
    set("nexttrack", () => store.getState().next());
    set("seekbackward", (d) => store.getState().seekBy(-(d.seekOffset ?? 10)));
    set("seekforward", (d) => store.getState().seekBy(d.seekOffset ?? 10));
    set("seekto", (d) => {
      if (typeof d.seekTime === "number") store.getState().seek(d.seekTime);
    });

    updateMetadata();
    const unsub = store.subscribe((s, prev) => {
      if (s.queue[s.index] !== prev.queue[prev.index]) {
        updateMetadata();
        updatePosition(true);
      }
      if (s.playing !== prev.playing || s.queue.length !== prev.queue.length) {
        ms.playbackState = s.queue.length ? (s.playing ? "playing" : "paused") : "none";
      }
      if (s.position !== prev.position || s.duration !== prev.duration) updatePosition(s.duration !== prev.duration);
    });
    const unsubResolved = subscribeResolved(updateMetadata);

    return () => {
      unsub();
      unsubResolved();
      for (const a of ["play", "pause", "stop", "previoustrack", "nexttrack", "seekbackward", "seekforward", "seekto"] as MediaSessionAction[]) {
        set(a, null);
      }
    };
  }, []);

  return null;
}
