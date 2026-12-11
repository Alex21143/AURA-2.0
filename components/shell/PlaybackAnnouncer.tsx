"use client";

import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/store/player";
import { getTrack } from "@/lib/catalog";

/**
 * Screen-reader announcements for audio state (polite live region). Announces meaningful
 * transitions only — track changes, pause/resume, and failures — never position ticks.
 */
export function PlaybackAnnouncer() {
  const trackId = usePlayer((s) => s.queue[s.index]);
  const status = usePlayer((s) => s.status);
  const [message, setMessage] = useState("");
  const last = useRef<{ trackId?: string; status?: string }>({});
  const announced = useRef<string | undefined>(undefined); // track already announced as playing

  useEffect(() => {
    const t = trackId ? getTrack(trackId) : undefined;
    const prev = last.current;
    last.current = { trackId, status };
    if (!t) return;
    const name = `${t.title} by ${t.artist}`;
    let next = "";
    if (status === "playing" && prev.status !== "playing") {
      next = announced.current === trackId ? `Resumed ${name}` : `Now playing ${name}`;
      announced.current = trackId;
    }
    else if (status === "ready" && prev.status === "playing" && prev.trackId === trackId) next = "Paused";
    else if (status === "unavailable" && prev.status !== "unavailable") next = `${name} isn't available to play`;
    else if (status === "blocked" && prev.status !== "blocked") next = "Playback was blocked by the browser. Press play to start.";
    else if (status === "network-error" && prev.status !== "network-error") next = `Network error while loading ${name}`;
    else if (status === "error" && prev.status !== "error") next = `Couldn't play ${name}`;
    // A paint-later update keeps the effect free of synchronous setState cascades.
    if (next) {
      const id = requestAnimationFrame(() => setMessage(next));
      return () => cancelAnimationFrame(id);
    }
  }, [trackId, status]);

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="playback-announcer">
      {message}
    </div>
  );
}
