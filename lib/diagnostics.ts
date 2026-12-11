"use client";

/**
 * Playback diagnostics: a small ring buffer of audio engine events, exposed in
 * Settings → Playback diagnostics and on window.__auraDiagnostics for debugging.
 */
export type DiagType =
  | "load"
  | "source"
  | "metadata"
  | "play-request"
  | "playing"
  | "pause"
  | "buffering"
  | "stalled"
  | "ended"
  | "play-rejected"
  | "autoplay-blocked"
  | "unavailable"
  | "network-error"
  | "media-error"
  | "volume"
  | "silent-guard"
  | "state-fix"
  | "duration-ok"
  | "duration-mismatch";

export interface DiagEvent {
  t: number;
  type: DiagType;
  detail?: string;
}

const MAX = 60;
const events: DiagEvent[] = [];
const listeners = new Set<() => void>();
let version = 0;

export function logAudio(type: DiagType, detail?: string) {
  events.push({ t: Date.now(), type, detail });
  if (events.length > MAX) events.shift();
  version++;
  listeners.forEach((l) => l());
  if (process.env.NODE_ENV !== "production") console.debug(`[aura:audio] ${type}${detail ? ` — ${detail}` : ""}`);
}

export function getAudioEvents(): readonly DiagEvent[] {
  return events;
}

export function subscribeDiagnostics(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function diagnosticsVersion() {
  return version;
}

if (typeof window !== "undefined") {
  (window as Window & { __auraDiagnostics?: unknown }).__auraDiagnostics = { events };
}
