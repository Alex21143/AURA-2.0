"use client";

import { create } from "zustand";
import { PLACE_MAP, clampU, type PlaceId } from "@/lib/journey";

export type Shot = "hero" | "street" | "skyline" | "balcony" | "covers" | "wires" | "page" | "detail";

/** Non-persisted state shared between the DOM and the 3D world (read in useFrame via getState()). */
interface WorldState {
  /** Environment preset id (playlist id or "default"). */
  envId: string;
  /** Accent colour taken from the current album artwork. */
  accent: string;
  shot: Shot;
  /** 0..1 progress through the home hero scroll scene. */
  heroProgress: number;
  onHome: boolean;
  /** 0 (clear) … 1 (fully dimmed behind page content). */
  dim: number;
  /** Increments to ask the camera for a short push-in (album selection). */
  focusToken: number;
  /** Increments on track change: a soft lighting swell. */
  swellToken: number;
  /** Where along the world's camera path the camera should be (see lib/journey.ts). */
  journeyTarget: number;
  /** "scroll": the home page drives it (fast follow); "travel": a destination was chosen (slow glide). */
  journeyMode: "scroll" | "travel";
  /** The place the camera is currently in (written by the 3D rig, ~a few times per second). */
  place: PlaceId;
  /** Set when the user picked a destination themselves; route changes then don't override it. */
  userPlace: PlaceId | null;
  /** A small destination label revealed by clicking a distant landmark (screen coords). */
  label: { text: string; sub?: string; place?: PlaceId; x: number; y: number; at: number } | null;
  showLabel: (l: { text: string; sub?: string; place?: PlaceId; x: number; y: number }) => void;
  setJourney: (u: number, mode: "scroll" | "travel") => void;
  /** Travel to a place along the path. `byUser` marks an explicit choice from the location menu. */
  travelTo: (place: PlaceId, byUser?: boolean) => void;
  setPlace: (p: PlaceId) => void;
  setEnv: (id: string) => void;
  setAccent: (c: string) => void;
  setShot: (s: Shot) => void;
  setHeroProgress: (p: number) => void;
  setOnHome: (v: boolean) => void;
  setDim: (d: number) => void;
  focus: () => void;
  swell: () => void;
}

export const useWorld = create<WorldState>()((set, get) => ({
  envId: "default",
  accent: "#8b7cf0",
  shot: "page",
  heroProgress: 0,
  onHome: false,
  dim: 0.6,
  focusToken: 0,
  swellToken: 0,
  journeyTarget: PLACE_MAP.get("city")!.u,
  journeyMode: "travel",
  label: null,
  showLabel: (l) => set({ label: { ...l, at: Date.now() } }),
  place: "city",
  userPlace: null,
  setJourney: (u, mode) => {
    const v = clampU(u);
    if (Math.abs(get().journeyTarget - v) > 1e-4 || get().journeyMode !== mode) set({ journeyTarget: v, journeyMode: mode });
  },
  travelTo: (place, byUser = false) => set({ journeyTarget: PLACE_MAP.get(place)!.u, journeyMode: "travel", userPlace: byUser ? place : get().userPlace }),
  setPlace: (place) => get().place !== place && set({ place }),
  setEnv: (envId) => get().envId !== envId && set({ envId }),
  setAccent: (accent) => get().accent !== accent && set({ accent }),
  setShot: (shot) => get().shot !== shot && set({ shot }),
  setHeroProgress: (heroProgress) => set({ heroProgress }),
  setOnHome: (onHome) => get().onHome !== onHome && set({ onHome }),
  setDim: (dim) => get().dim !== dim && set({ dim }),
  focus: () => set({ focusToken: get().focusToken + 1 }),
  swell: () => set({ swellToken: get().swellToken + 1 }),
}));
