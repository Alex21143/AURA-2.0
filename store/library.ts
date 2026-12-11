"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UserPlaylist } from "@/lib/types";
import { PLAYLIST_MAP, hasTrack } from "@/lib/catalog";
import { auraStorage } from "@/store/storage";
import { USER_PLAYLIST_PREFIX } from "@/lib/constants";

export { USER_PLAYLIST_PREFIX };

export interface LibraryState {
  playlists: UserPlaylist[];
  favoritePlaylists: string[];
  recentSearches: string[];

  createPlaylist: (title: string, description?: string, trackIds?: string[]) => UserPlaylist;
  renamePlaylist: (id: string, title: string, description?: string) => void;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (id: string, trackIds: string[]) => number;
  removeFromPlaylist: (id: string, trackIndex: number) => void;
  toggleFavoritePlaylist: (id: string) => void;
  addRecentSearch: (q: string) => void;
  removeRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
}


function newId(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${USER_PLAYLIST_PREFIX}${rand}`;
}

const cleanTitle = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 80);

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      playlists: [],
      favoritePlaylists: [],
      recentSearches: [],

      createPlaylist: (title, description = "", trackIds = []) => {
        const now = Date.now();
        const playlist: UserPlaylist = {
          id: newId(),
          title: cleanTitle(title) || `My Playlist #${get().playlists.length + 1}`,
          description: description.trim().slice(0, 300),
          trackIds: trackIds.filter((id) => hasTrack(id)),
          createdAt: now,
          updatedAt: now,
        };
        set({ playlists: [playlist, ...get().playlists] });
        return playlist;
      },

      renamePlaylist: (id, title, description) => {
        const t = cleanTitle(title);
        if (!t) return;
        set({
          playlists: get().playlists.map((p) =>
            p.id === id
              ? { ...p, title: t, description: description !== undefined ? description.trim().slice(0, 300) : p.description, updatedAt: Date.now() }
              : p,
          ),
        });
      },

      deletePlaylist: (id) =>
        set({
          playlists: get().playlists.filter((p) => p.id !== id),
          favoritePlaylists: get().favoritePlaylists.filter((f) => f !== id),
        }),

      addToPlaylist: (id, trackIds) => {
        let added = 0;
        set({
          playlists: get().playlists.map((p) => {
            if (p.id !== id) return p;
            const fresh = trackIds.filter((t) => hasTrack(t) && !p.trackIds.includes(t));
            added = fresh.length;
            return fresh.length ? { ...p, trackIds: [...p.trackIds, ...fresh], updatedAt: Date.now() } : p;
          }),
        });
        return added;
      },

      removeFromPlaylist: (id, trackIndex) =>
        set({
          playlists: get().playlists.map((p) =>
            p.id === id && trackIndex >= 0 && trackIndex < p.trackIds.length
              ? { ...p, trackIds: p.trackIds.filter((_, i) => i !== trackIndex), updatedAt: Date.now() }
              : p,
          ),
        }),

      toggleFavoritePlaylist: (id) => {
        const favs = get().favoritePlaylists;
        set({ favoritePlaylists: favs.includes(id) ? favs.filter((f) => f !== id) : [id, ...favs] });
      },

      addRecentSearch: (q) => {
        const query = q.trim();
        if (query.length < 2) return;
        const rest = get().recentSearches.filter((s) => s.toLowerCase() !== query.toLowerCase());
        set({ recentSearches: [query, ...rest].slice(0, 8) });
      },
      removeRecentSearch: (q) => set({ recentSearches: get().recentSearches.filter((s) => s !== q) }),
      clearRecentSearches: () => set({ recentSearches: [] }),
    }),
    {
      name: "aura-library",
      version: 1,
      storage: auraStorage,
      skipHydration: true,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<LibraryState>;
        const playlists = (p.playlists ?? []).map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((t) => hasTrack(t)) }));
        const ids = new Set([...playlists.map((pl) => pl.id), ...PLAYLIST_MAP.keys()]);
        return {
          ...current,
          ...p,
          playlists,
          favoritePlaylists: (p.favoritePlaylists ?? []).filter((id) => ids.has(id)),
          recentSearches: p.recentSearches ?? [],
        };
      },
    },
  ),
);
