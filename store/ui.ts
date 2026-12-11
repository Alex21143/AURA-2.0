"use client";

import { create } from "zustand";

export interface Toast {
  id: number;
  message: string;
  tone?: "default" | "error";
  action?: { label: string; href?: string; onClick?: () => void };
}

export interface CinematicTransition {
  rect: { x: number; y: number; width: number; height: number };
  seed: string;
  colors: [string, string, string];
  imageUrl?: string;
  href: string;
  token: number;
}

interface UIState {
  hydrated: boolean;
  nowPlayingOpen: boolean;
  queueOpen: boolean;
  shortcutsOpen: boolean;
  toasts: Toast[];
  transition: CinematicTransition | null;
  playlistPicker: { trackIds: string[] } | null;
  /** True while the home hero owns the screen; the shell chrome steps back. */
  immersive: boolean;

  setImmersive: (v: boolean) => void;
  setHydrated: () => void;
  setNowPlayingOpen: (v: boolean) => void;
  setQueueOpen: (v: boolean) => void;
  setShortcutsOpen: (v: boolean) => void;
  toast: (message: string, opts?: Omit<Toast, "id" | "message">) => void;
  dismissToast: (id: number) => void;
  /** Pause auto-dismiss while the pointer or keyboard focus is on a toast. */
  holdToast: (id: number) => void;
  releaseToast: (id: number) => void;
  startTransition: (t: Omit<CinematicTransition, "token">) => void;
  endTransition: () => void;
  openPlaylistPicker: (trackIds: string[]) => void;
  closePlaylistPicker: () => void;
}

let toastId = 0;
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();
/** Toasts with an action stay long enough to reach by keyboard / screen reader (WCAG 2.2.1). */
const toastDuration = (opts?: { tone?: string; action?: unknown }) => (opts?.action ? 10_000 : opts?.tone === "error" ? 5200 : 3200);
function scheduleDismiss(id: number, ms: number) {
  clearTimeout(toastTimers.get(id));
  toastTimers.set(id, setTimeout(() => useUI.getState().dismissToast(id), ms));
}

export const useUI = create<UIState>()((set, get) => ({
  hydrated: false,
  nowPlayingOpen: false,
  queueOpen: false,
  shortcutsOpen: false,
  toasts: [],
  transition: null,
  playlistPicker: null,
  immersive: false,

  setImmersive: (immersive) => get().immersive !== immersive && set({ immersive }),
  setHydrated: () => set({ hydrated: true }),
  setNowPlayingOpen: (nowPlayingOpen) => set({ nowPlayingOpen, queueOpen: nowPlayingOpen ? false : get().queueOpen }),
  setQueueOpen: (queueOpen) => set({ queueOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  toast: (message, opts) => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-2), { id, message, ...opts }] });
    scheduleDismiss(id, toastDuration(opts));
  },
  dismissToast: (id) => {
    clearTimeout(toastTimers.get(id));
    toastTimers.delete(id);
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
  holdToast: (id) => {
    clearTimeout(toastTimers.get(id));
    toastTimers.delete(id);
  },
  releaseToast: (id) => {
    if (get().toasts.some((t) => t.id === id)) scheduleDismiss(id, 3000);
  },
  startTransition: (t) => set({ transition: { ...t, token: Date.now() } }),
  endTransition: () => set({ transition: null }),
  openPlaylistPicker: (trackIds) => set({ playlistPicker: { trackIds } }),
  closePlaylistPicker: () => set({ playlistPicker: null }),
}));

export const toast = (message: string, opts?: Omit<Toast, "id" | "message">) => useUI.getState().toast(message, opts);
