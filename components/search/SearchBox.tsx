"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Clock, Disc3, ListMusic, Mic2, Music2, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { search, type SearchResult } from "@/lib/search";
import { cn } from "@/lib/format";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";

export const KIND_ICON = { track: Music2, artist: Mic2, album: Disc3, playlist: ListMusic } as const;

export function activateResult(result: SearchResult, router: ReturnType<typeof useRouter>, query: string) {
  useLibrary.getState().addRecentSearch(query);
  if (result.kind === "track") {
    // The song plays now and the library lines up after it; the listener's shuffle setting is kept.
    usePlayer.getState().playTracks([result.id], 0, { type: "search", label: `Search: “${query}”`, href: `/search?q=${encodeURIComponent(query)}` });
  } else {
    router.push(result.href);
  }
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Global search field with instant suggestions (ARIA combobox). */
export function SearchBox({ className }: { className?: string }) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const debounced = useDeferredValue(useDebounced(value, 120));
  const userPlaylists = useLibrary((s) => s.playlists);
  const recent = useLibrary((s) => s.recentSearches);

  const results = useMemo(() => search(debounced, userPlaylists, 6), [debounced, userPlaylists]);
  const showRecent = !value.trim() && recent.length > 0;
  const items: Array<{ type: "result"; r: SearchResult } | { type: "recent"; q: string }> = showRecent
    ? recent.slice(0, 6).map((q) => ({ type: "recent" as const, q }))
    : results.top.slice(0, 7).map((r) => ({ type: "result" as const, r }));

  const submit = (q: string) => {
    const query = q.trim();
    if (!query) return;
    useLibrary.getState().addRecentSearch(query);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };

  const choose = (i: number) => {
    const item = debounced === value ? items[i] : undefined;
    if (!item) return submit(value);
    if (item.type === "recent") {
      setValue(item.q);
      submit(item.q);
      return;
    }
    activateResult(item.r, router, value);
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <div className="glass flex h-11 items-center gap-2.5 rounded-full pl-4 pr-1.5 transition-[box-shadow] focus-within:shadow-[0_0_0_1px_rgba(207,197,251,0.35),0_20px_50px_-20px_rgba(0,0,0,0.8)]">
        <Search size={16} className="shrink-0 text-silver-400" aria-hidden />
        <input
          ref={inputRef}
          data-global-search
          type="search"
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-label="Search songs, artists, albums and playlists"
          placeholder="Search songs, artists, albums…"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 140)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(items.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (active >= 0) choose(active);
              else submit(value);
            } else if (e.key === "Escape") {
              // preventDefault keeps Chrome from also clearing the <input type="search"> text.
              e.preventDefault();
              e.stopPropagation();
              if (open && items.length) setOpen(false);
              else inputRef.current?.blur();
            }
          }}
          className="h-full w-full min-w-0 bg-transparent text-sm text-mist placeholder:text-silver-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setValue("");
              inputRef.current?.focus();
            }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-silver-400 hover:bg-white/10 hover:text-mist"
          >
            <X size={15} />
          </button>
        ) : (
          <kbd className="mr-2 hidden rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-silver-500 lg:block">/</kbd>
        )}
      </div>

      <AnimatePresence>
        {open && (items.length > 0 || (value.trim() && debounced === value)) && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="glass-strong absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-3xl p-2"
          >
            {showRecent && <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-[0.2em] text-silver-500">Recent searches</p>}
            <ul id={listId} role="listbox" aria-label="Search suggestions">
              {items.map((item, i) => {
                const Icon = item.type === "recent" ? Clock : KIND_ICON[item.r.kind];
                return (
                  <li
                    key={item.type === "recent" ? `q-${item.q}` : `${item.r.kind}-${item.r.id}`}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(i)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors",
                      i === active ? "bg-white/[0.08]" : "hover:bg-white/[0.05]",
                    )}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-silver-300">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-mist">{item.type === "recent" ? item.q : item.r.title}</span>
                      {item.type === "result" && <span className="block truncate text-xs text-silver-500">{item.r.subtitle}</span>}
                    </span>
                    {item.type === "result" && item.r.kind === "track" && <span className="text-[11px] text-silver-500">Play</span>}
                  </li>
                );
              })}
            </ul>
            {!showRecent && value.trim() && debounced === value && results.total === 0 && (
              <p className="px-3 py-4 text-sm text-silver-400">No matches for “{value.trim()}”.</p>
            )}
            {!showRecent && value.trim() && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => submit(value)}
                className="mt-1 w-full rounded-2xl px-3 py-2.5 text-left text-sm text-lavender-300 hover:bg-white/[0.05]"
              >
                See all results for “{value.trim()}”
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
