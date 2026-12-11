import { createJSONStorage, type StateStorage } from "zustand/middleware";

/** In-memory fallback so stores work in SSR, tests and private-mode browsers that block storage. */
const memory = new Map<string, string>();
const memoryStorage: StateStorage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

function safeLocalStorage(): StateStorage {
  try {
    if (typeof window === "undefined" || !window.localStorage) return memoryStorage;
    const probe = "__aura_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return {
      getItem: (k) => {
        try {
          return window.localStorage.getItem(k);
        } catch {
          return null;
        }
      },
      setItem: (k, v) => {
        try {
          window.localStorage.setItem(k, v);
        } catch {
          /* quota exceeded or blocked: keep running without persistence */
        }
      },
      removeItem: (k) => {
        try {
          window.localStorage.removeItem(k);
        } catch {
          /* ignore */
        }
      },
    };
  } catch {
    return memoryStorage;
  }
}

export const auraStorage = createJSONStorage(safeLocalStorage);
