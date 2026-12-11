"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlbumCard, ArtistCard, PlaylistCard } from "@/components/cards/Cards";
import { activateResult, KIND_ICON, useDebounced } from "@/components/search/SearchBox";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { EmptyState, SectionHeader } from "@/components/ui/primitives";
import { AudiusResults } from "@/components/search/AudiusResults";
import { AUDIUS_ENABLED } from "@/lib/features";
import { GENRES, PLAYLISTS, PLAYLIST_MAP } from "@/lib/catalog";
import { cn, pluralize } from "@/lib/format";
import { useHydrated } from "@/lib/hooks";
import { search, type SearchKind, type SearchResult } from "@/lib/search";
import { useLibrary } from "@/store/library";

type Tab = "all" | SearchKind;
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "all", label: "All" },
  { id: "track", label: "Songs" },
  { id: "artist", label: "Artists" },
  { id: "album", label: "Albums" },
  { id: "playlist", label: "Playlists" },
];

export function SearchView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(params.get("q") ?? "");
  const [tab, setTab] = useState<Tab>("all");
  const [active, setActive] = useState(-1);
  const debounced = useDebounced(value, 150);
  const userPlaylists = useLibrary((s) => s.playlists);
  const recent = useLibrary((s) => s.recentSearches);
  const { removeRecentSearch, clearRecentSearches, addRecentSearch } = useLibrary.getState();

  // Keep the URL in sync (shareable searches, back button works) without adding history entries per keystroke.
  useEffect(() => {
    const q = debounced.trim();
    const current = params.get("q") ?? "";
    if (q === current) return;
    router.replace(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname, { scroll: false });
  }, [debounced, params, pathname, router]);

  // Respond to external URL changes (e.g. header search submitting while already here).
  const urlQ = params.get("q") ?? "";
  const lastUrlQ = useRef(urlQ);
  useEffect(() => {
    if (urlQ !== lastUrlQ.current) {
      lastUrlQ.current = urlQ;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror navigation into the controlled field
      if (urlQ !== debounced.trim()) setValue(urlQ);
    }
  }, [urlQ, debounced]);

  useEffect(() => {
    if (!params.get("q")) inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus only on first mount
  }, []);

  const results = useMemo(() => search(debounced, userPlaylists, 50), [debounced, userPlaylists]);
  const flat: SearchResult[] = useMemo(() => {
    if (tab === "all") return results.top;
    return { track: results.tracks, artist: results.artists, album: results.albums, playlist: results.playlists }[tab];
  }, [results, tab]);

  const hasQuery = debounced.trim().length > 0;
  const counts: Record<Tab, number> = {
    all: results.total,
    track: results.tracks.length,
    artist: results.artists.length,
    album: results.albums.length,
    playlist: results.playlists.length,
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(flat.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Use fresh results if the debounce hasn't caught up with the typed text yet.
      const list = debounced === value ? flat : search(value, userPlaylists, 50).top;
      const target = list[active >= 0 && debounced === value ? active : 0];
      if (target) activateResult(target, router, value.trim());
    } else if (e.key === "Escape") {
      e.preventDefault(); // we decide what Escape clears, not the browser's native search-input behaviour
      e.stopPropagation();
      if (active >= 0) setActive(-1);
      else if (value) setValue("");
      else inputRef.current?.blur();
    }
  };

  return (
    <PageContainer>
      <h1 className="sr-only">Search</h1>
      <div className="mb-8">
        <div className="glass glass-rim flex h-16 items-center gap-3 rounded-full px-6 md:h-[72px]">
          <Search size={22} className="shrink-0 text-silver-400" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setActive(-1);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => addRecentSearch(value)}
            placeholder="What do you want to hear?"
            aria-label="Search songs, artists, albums and playlists"
            aria-controls="search-results"
            aria-activedescendant={active >= 0 ? `sr-${active}` : undefined}
            className="h-full w-full bg-transparent text-lg tracking-tight text-mist placeholder:text-silver-500 focus:outline-none md:text-2xl [&::-webkit-search-cancel-button]:hidden"
            data-testid="search-input"
          />
          {value && (
            <button type="button" aria-label="Clear search" onClick={() => { setValue(""); inputRef.current?.focus(); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-silver-400 hover:bg-white/10 hover:text-mist">
              <X size={18} />
            </button>
          )}
        </div>
        <p className="mt-3 px-6 text-xs text-silver-600">↑ ↓ to move · Enter to play or open · Esc to clear</p>
      </div>

      {!hasQuery ? (
        <div>
          {hydrated && recent.length > 0 && (
            <section className="mb-12">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">Recent searches</h2>
                <button type="button" onClick={clearRecentSearches} className="text-sm text-silver-400 hover:text-mist">
                  Clear all
                </button>
              </div>
              <ul className="flex flex-wrap gap-2">
                {recent.map((q) => (
                  <li key={q} className="glass-subtle flex items-center rounded-full pl-4 pr-1">
                    <button type="button" onClick={() => setValue(q)} className="py-2 text-sm">
                      {q}
                    </button>
                    <button type="button" aria-label={`Remove ${q} from recent searches`} onClick={() => removeRecentSearch(q)} className="ml-1 grid h-7 w-7 place-items-center rounded-full text-silver-500 hover:bg-white/10 hover:text-mist">
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="mb-12">
            <h2 className="mb-4 text-lg font-semibold tracking-tight">Try searching for</h2>
            <div className="flex flex-wrap gap-2">
              {["Mariah Carey", "The Script", "LANY", "Arthur Nery", "heartbreak", "Malibu", "OPM", "acoustic"].map((s) => (
                <button key={s} type="button" onClick={() => setValue(s)} className="glass-subtle h-10 rounded-full px-4 text-sm text-silver-300 hover:bg-white/[0.07] hover:text-mist">
                  {s}
                </button>
              ))}
            </div>
          </section>
          <section>
            <SectionHeader title="Browse playlists" />
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
              {PLAYLISTS.slice(0, 5).map((p) => (
                <PlaylistCard key={p.id} id={p.id} title={p.title} subtitle={p.tagline} trackIds={p.trackIds} />
              ))}
            </div>
            <p className="mt-8 text-sm text-silver-500">
              Or browse by genre: {GENRES.map((g, i) => (
                <span key={g}>
                  {i > 0 && ", "}
                  <Link href={`/explore?genre=${encodeURIComponent(g)}`} className="tap text-silver-300 hover:text-mist hover:underline">{g}</Link>
                </span>
              ))}
            </p>
          </section>
        </div>
      ) : (
        <div id="search-results">
          <div className="no-scrollbar -mx-5 mb-8 flex gap-2 overflow-x-auto px-5" role="tablist" aria-label="Result categories">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  setActive(-1);
                }}
                className={cn("h-9 shrink-0 rounded-full px-4 text-sm transition-colors", tab === t.id ? "bg-mist text-ink-950" : "glass-subtle text-silver-300 hover:text-mist")}
              >
                {t.label}
                {counts[t.id] > 0 && <span className={cn("ml-1.5 text-xs", tab === t.id ? "text-ink-700" : "text-silver-500")}>{counts[t.id]}</span>}
              </button>
            ))}
          </div>

          {AUDIUS_ENABLED && <AudiusResults query={debounced} tab={tab as "all" | "track" | "artist" | "album" | "playlist"} />}
          {results.total === 0 ? (
            <EmptyState icon={<Search />} title={`No results for “${debounced.trim()}” in AURA's catalog`} body="Check the spelling, try fewer words, or search for an artist or album instead." />
          ) : tab === "all" ? (
            <AllResults results={results} active={active} query={value.trim()} />
          ) : tab === "track" ? (
            <TrackList trackIds={results.tracks.map((r) => r.id)} context={{ type: "search", label: `Search: “${debounced}”`, href: `/search?q=${encodeURIComponent(debounced)}` }} />
          ) : tab === "artist" ? (
            <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">{results.artists.map((r) => <ArtistCard key={r.id} id={r.id} />)}</div>
          ) : tab === "album" ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">{results.albums.map((r) => <AlbumCard key={r.id} id={r.id} />)}</div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
              {results.playlists.map((r) => {
                const c = PLAYLIST_MAP.get(r.id);
                const u = userPlaylists.find((p) => p.id === r.id);
                return <PlaylistCard key={r.id} id={r.id} title={r.title} subtitle={r.subtitle} trackIds={c?.trackIds ?? u?.trackIds ?? []} />;
              })}
            </div>
          )}
          {tab !== "all" && flat.length > 0 && <p className="mt-6 text-xs text-silver-600">{pluralize(flat.length, "result")}</p>}
        </div>
      )}
    </PageContainer>
  );
}

function AllResults({ results, active, query }: { results: ReturnType<typeof search>; active: number; query: string }) {
  const router = useRouter();
  const [top, ...rest] = results.top;
  const TopIcon = KIND_ICON[top.kind];
  return (
    <div className="space-y-12">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
        <section aria-labelledby="top-result">
          <h2 id="top-result" className="mb-4 text-lg font-semibold tracking-tight">
            Top result
          </h2>
          <button
            id="sr-0"
            type="button"
            onClick={() => activateResult(top, router, query)}
            className={cn("glass-subtle group w-full rounded-[var(--radius-glass)] p-6 text-left transition-colors hover:bg-white/[0.07]", active === 0 && "ring-1 ring-lavender-300/50")}
            data-testid="top-result"
          >
            <span className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-white/[0.06] text-lavender-300">
              <TopIcon size={26} />
            </span>
            <span className="block text-3xl font-semibold tracking-tight">{top.title}</span>
            <span className="mt-1 block text-sm text-silver-400">{top.subtitle}</span>
            <span className="mt-5 inline-flex rounded-full bg-mist px-4 py-1.5 text-xs font-medium text-ink-950">{top.kind === "track" ? "Play" : "Open"}</span>
          </button>
        </section>
        <section aria-labelledby="best-matches">
          <h2 id="best-matches" className="mb-4 text-lg font-semibold tracking-tight">
            Best matches
          </h2>
          <ul className="space-y-1">
            {rest.slice(0, 6).map((r, i) => {
              const Icon = KIND_ICON[r.kind];
              return (
                <li key={`${r.kind}-${r.id}`}>
                  <button
                    id={`sr-${i + 1}`}
                    type="button"
                    onClick={() => activateResult(r, router, query)}
                    className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.05]", active === i + 1 && "bg-white/[0.07]")}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-silver-300">
                      <Icon size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{r.title}</span>
                      <span className="block truncate text-xs text-silver-500">{r.subtitle}</span>
                    </span>
                    <span className="text-[11px] uppercase tracking-[0.15em] text-silver-600">{r.kind === "track" ? "Song" : r.kind}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      {results.tracks.length > 0 && (
        <section>
          <SectionHeader title="Songs" />
          <TrackList trackIds={results.tracks.slice(0, 8).map((r) => r.id)} context={{ type: "search", label: `Search: “${query}”`, href: `/search?q=${encodeURIComponent(query)}` }} />
        </section>
      )}
      {results.artists.length > 0 && (
        <section>
          <SectionHeader title="Artists" />
          <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">{results.artists.slice(0, 6).map((r) => <ArtistCard key={r.id} id={r.id} />)}</div>
        </section>
      )}
      {results.albums.length > 0 && (
        <section>
          <SectionHeader title="Albums" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">{results.albums.slice(0, 5).map((r) => <AlbumCard key={r.id} id={r.id} />)}</div>
        </section>
      )}
      {results.playlists.length > 0 && (
        <section>
          <SectionHeader title="Playlists" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {results.playlists.slice(0, 5).map((r) => (
              <PlaylistCard key={r.id} id={r.id} title={r.title} subtitle={r.subtitle} trackIds={PLAYLIST_MAP.get(r.id)?.trackIds ?? useLibrary.getState().playlists.find((p) => p.id === r.id)?.trackIds ?? []} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
