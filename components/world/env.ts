"use client";

import { createContext, useContext } from "react";
import * as THREE from "three";
import { environmentFor } from "@/lib/environments";
import { useWorld } from "@/store/world";

/**
 * The live, frame-by-frame environment shared by every system in the city.
 * One controller blends it toward the current playlist preset; every effect (clouds, rain,
 * petals, cables, lighting…) reads from it, so weather and wind stay coherent.
 */
export const COLOR_KEYS = ["skyTop", "skyMid", "skyHorizon", "fog", "moonColor", "cloudTint", "cloudRim", "windowColor", "facade", "road", "lampColor", "ambient", "particleColor", "sunColor", "water"] as const;
export const NUM_KEYS = ["moonSize", "sunset", "stars", "cloudOpacity", "windowLit", "rain", "wet", "windAngle", "windStrength", "shootingStars", "lightning", "petals", "leaves", "dust", "haze", "fogNear", "fogFar"] as const;
type ColorKey = (typeof COLOR_KEYS)[number];
type NumKey = (typeof NUM_KEYS)[number];

export interface LiveEnv extends Record<ColorKey, THREE.Color>, Record<NumKey, number> {
  accent: THREE.Color;
  /** 0.35 paused … 1 playing. */
  activity: number;
  swell: number;
  focus: number;
  /** Centralised wind: current velocity (x = across the street, z = along it), gust 0–1. */
  wind: THREE.Vector2;
  gust: number;
  /** Integrated wind displacement — shaders use this so wind changes never make particles jump. */
  windOffset: THREE.Vector2;
  /** Distant lightning flash intensity 0–1. */
  flash: number;
  /** Real audio level 0–1 from the analyser (0 when there is no real signal — never simulated). */
  level: number;
  time: number;
}

export function createLive(): LiveEnv {
  const e = environmentFor(useWorld.getState().envId);
  const live = {
    accent: new THREE.Color(useWorld.getState().accent),
    activity: 0.4,
    swell: 0,
    focus: 0,
    wind: new THREE.Vector2(),
    gust: 0,
    windOffset: new THREE.Vector2(),
    flash: 0,
    level: 0,
    time: 0,
  } as LiveEnv;
  for (const k of COLOR_KEYS) live[k] = new THREE.Color(e[k]);
  for (const k of NUM_KEYS) live[k] = e[k];
  return live;
}

export const EnvCtx = createContext<LiveEnv | null>(null);
export const useEnv = () => useContext(EnvCtx)!;

/** Smooth pseudo-random gusts from layered sines (cheap, continuous, no per-object randomness). */
export function gustAt(t: number) {
  const g = 0.5 + 0.28 * Math.sin(t * 0.31) + 0.14 * Math.sin(t * 0.83 + 1.7) + 0.08 * Math.sin(t * 2.1 + 0.4);
  return Math.min(1, Math.max(0, g));
}

let flashQueue: number[] = [];
/** Advances wind and lightning; called once per frame by the environment controller. */
export function stepAtmosphere(live: LiveEnv, dt: number) {
  live.time += dt;
  live.gust = gustAt(live.time);
  const speed = live.windStrength * (0.55 + live.gust * 0.9) * 3.2;
  live.wind.set(Math.cos(live.windAngle) * speed, Math.sin(live.windAngle) * speed);
  live.windOffset.addScaledVector(live.wind, dt);
  // Lightning: rare, distant double-flicker. Rate scales with the preset and the rain amount.
  if (live.lightning * live.rain > 0.05 && !flashQueue.length && Math.random() < dt * live.lightning * live.rain * 0.09) {
    const now = live.time;
    flashQueue = [now, now + 0.09, now + 0.2 + Math.random() * 0.25];
  }
  let f = 0;
  for (const s of flashQueue) {
    const age = live.time - s;
    if (age >= 0 && age < 0.45) f = Math.max(f, Math.exp(-age * 9) * (s === flashQueue[0] ? 0.7 : 1));
  }
  if (flashQueue.length && live.time - flashQueue[flashQueue.length - 1] > 0.6) flashQueue = [];
  live.flash = f;
}
