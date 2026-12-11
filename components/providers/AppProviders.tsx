"use client";

import { MotionConfig } from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { YouTubeEngine } from "@/components/engine/YouTubeEngine";
import { YOUTUBE_ENABLED } from "@/lib/playback";
import { AudioEngine } from "@/components/engine/AudioEngine";
import { MediaSessionBridge } from "@/components/engine/MediaSession";
import { KeyboardShortcuts } from "@/components/providers/KeyboardShortcuts";
import { useReducedMotion } from "@/lib/hooks";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";
import { useSettings } from "@/store/settings";
import { useUI } from "@/store/ui";

function StoreHydrator() {
  useEffect(() => {
    Promise.all([
      usePlayer.persist.rehydrate(),
      useLibrary.persist.rehydrate(),
      useSettings.persist.rehydrate(),
    ]).finally(() => useUI.getState().setHydrated());

    // Keep tabs in sync: favourites or playlists edited in one tab show up in the others.
    const onStorage = (e: StorageEvent) => {
      if (e.key === "aura-library") void useLibrary.persist.rehydrate();
      if (e.key === "aura-settings") void useSettings.persist.rehydrate();
      if (e.key === "aura-player") {
        const before = usePlayer.getState();
        try {
          const next = JSON.parse(e.newValue ?? "{}")?.state ?? {};
          usePlayer.setState({ favorites: next.favorites ?? before.favorites });
        } catch {
          /* ignore malformed */
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}

function MotionAttribute() {
  const pref = useSettings((s) => s.motion);
  useEffect(() => {
    document.documentElement.dataset.motion = pref;
  }, [pref]);
  return null;
}

function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"} transition={{ ease: [0.22, 1, 0.36, 1] }}>
      <StoreHydrator />
      <MotionAttribute />
      <AudioEngine />
      {YOUTUBE_ENABLED && <YouTubeEngine />}
      <MediaSessionBridge />
      <KeyboardShortcuts />
      <ServiceWorkerRegistration />
      {children}
    </MotionConfig>
  );
}
