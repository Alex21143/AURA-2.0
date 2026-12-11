"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getTrack } from "@/lib/catalog";
import { peekResolved, subscribeResolved } from "@/lib/preview";
import type { Track } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { useSettings } from "@/store/settings";
import { useUI } from "@/store/ui";
import { useAlbumArtwork, albumRuntimeEnabled } from "@/lib/imagery";

export function useHydrated(): boolean {
  return useUI((s) => s.hydrated);
}

export function useMediaQuery(query: string, serverValue = false): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** True when motion should be minimised (OS preference or AURA setting). */
export function useReducedMotion(): boolean {
  const system = useMediaQuery("(prefers-reduced-motion: reduce)");
  const pref = useSettings((s) => s.motion);
  if (pref === "reduced") return true;
  if (pref === "full") return false;
  return system;
}

export function useCurrentTrack(): Track | undefined {
  const id = usePlayer((s) => s.queue[s.index]);
  return id ? getTrack(id) : undefined;
}

export function useIsCurrent(trackId: string): { current: boolean; playing: boolean } {
  const current = usePlayer((s) => s.queue[s.index] === trackId);
  const playing = usePlayer((s) => s.queue[s.index] === trackId && s.playing);
  return { current, playing };
}

/** Official album cover for a track: album registry first, then the preview lookup's artwork. */
export function useOfficialArtwork(track: Track | undefined): string | undefined {
  const allowed = useSettings((s) => s.officialArtwork);
  const album = useAlbumArtwork(track?.albumId);
  const art = useSyncExternalStore(
    subscribeResolved,
    () => (track ? peekResolved(track)?.artworkUrl : undefined),
    () => undefined,
  );
  if (!allowed) return undefined;
  return track?.remote?.artworkUrl ?? album?.albumArtworkUrl ?? (albumRuntimeEnabled() ? art : undefined);
}

export type DeviceTier = "high" | "low" | "none";

/** Rough capability estimate used to scale the 3D scene. */
export function useDeviceTier(): DeviceTier {
  const quality = useSettings((s) => s.quality);
  const reduced = useReducedMotion();
  const [auto, setAuto] = useState<DeviceTier>("low");

  useEffect(() => {
    let tier: DeviceTier = "high";
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) tier = "none";
    } catch {
      tier = "none";
    }
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const small = window.innerWidth < 768;
    if (tier !== "none") {
      if ((nav.deviceMemory && nav.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || coarse || small) tier = "low";
      if (nav.connection?.saveData) tier = "none";
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- capability detection must run on the client after mount
    setAuto(tier);
  }, []);

  if (quality === "off" || reduced) return "none";
  if (quality === "high") return auto === "none" ? "none" : "high";
  if (quality === "low") return auto === "none" ? "none" : "low";
  return auto;
}

/** Reads ?track= on the client so pages can stay statically generated. */
export function useTrackHighlight(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- query string is only read after hydration
    setId(new URLSearchParams(window.location.search).get("track"));
  }, []);
  return id;
}
