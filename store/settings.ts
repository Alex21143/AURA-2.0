"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { auraStorage } from "@/store/storage";
import { setPreviewsAllowed } from "@/lib/playback";

export type MotionPreference = "system" | "reduced" | "full";
export type VisualQuality = "auto" | "high" | "low" | "off";

export interface SettingsState {
  motion: MotionPreference;
  quality: VisualQuality;
  customCursor: boolean;
  officialArtwork: boolean;
  /** Play Apple's 30-second preview (always labelled Preview) when a song has no full-length source. */
  previews: boolean;
  setPreviews: (v: boolean) => void;
  /** Let the world respond (gently) to the real audio signal where the browser allows it. */
  reactiveWorld: boolean;
  /** 3D frame rate: "auto" follows the display (60/90/120 Hz) and adapts; "balanced" = 60; "saver" = 30. */
  smoothness: "auto" | "balanced" | "saver";
  setSmoothness: (v: "auto" | "balanced" | "saver") => void;
  setReactiveWorld: (v: boolean) => void;
  displayName: string;
  setMotion: (m: MotionPreference) => void;
  setQuality: (q: VisualQuality) => void;
  setCustomCursor: (v: boolean) => void;
  setOfficialArtwork: (v: boolean) => void;
  setDisplayName: (n: string) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      motion: "system",
      quality: "auto",
      customCursor: true,
      officialArtwork: true,
      previews: true,
      reactiveWorld: true,
      smoothness: "auto",
      displayName: "",
      setMotion: (motion) => set({ motion }),
      setQuality: (quality) => set({ quality }),
      setCustomCursor: (customCursor) => set({ customCursor }),
      setOfficialArtwork: (officialArtwork) => set({ officialArtwork }),
      setSmoothness: (smoothness) => set({ smoothness }),
      setPreviews: (previews) => {
        setPreviewsAllowed(previews);
        set({ previews });
      },
      setReactiveWorld: (reactiveWorld) => set({ reactiveWorld }),
      setDisplayName: (displayName) => set({ displayName: displayName.slice(0, 40) }),
    }),
    { name: "aura-settings", version: 1, storage: auraStorage, skipHydration: true },
  ),
);

// Keep the playback rules in step with the stored setting (also after rehydration).
setPreviewsAllowed(useSettings.getState().previews);
useSettings.subscribe((s) => setPreviewsAllowed(s.previews));
