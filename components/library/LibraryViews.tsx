"use client";

import { Clock3, Disc3, Heart, ListMusic, ListOrdered, Mic2, Plus, Settings, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlbumCard, ArtistCard, PlaylistCard } from "@/components/cards/Cards";
import { CreatePlaylistDialog } from "@/components/library/PlaylistDialogs";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { Button, EmptyState, PageHeader, SectionHeader } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { ALBUMS, ALL_ARTISTS, PLAYLISTS, PLAYLIST_MAP, totalDuration } from "@/lib/catalog";
import { cn, formatTotal, pluralize, relativeTime } from "@/lib/format";
import { useHydrated } from "@/lib/hooks";
import { normalize } from "@/lib/search";
import { useLibrary } from "@/store/library";
import { usePlayer } from "@/store/player";
import { toast } from "@/store/ui";
import { AUDIUS_ENABLED } from "@/lib/features";

function GridSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: n }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-square rounded-[26px]" />
          <div className="skeleton mt-3 h-4 w-2/3 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function UserPlaylistGrid({ onCreate }: { onCreate: () => void }) {
  const hydrated = useHydrated();
  const playlists = useLibrary((s) => s.playlists);
  if (!hydrated) return <GridSkeleton n={3} />;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
      <button
        type="button"
        onClick={onCreate}
        className="group flex aspect-square flex-col items-center justify-center gap-3 rounded-[26px] border border-dashed border-white/15 text-silver-400 transition-colors hover:border-lavender-300/40 hover:bg-white/[0.03] hover:text-mist"
        data-testid="create-playlist"
      >
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.06] transition-transform group-hover:scale-110">
          <Plus size={22} />
        </span>
        <span className="text-sm font-medium">New playlist</span>
      </button>
      {playlists.map((p) => (
        <PlaylistCard key={p.id} id={p.id} title={p.title} subtitle={pluralize(p.trackIds.length, "song")} trackIds={p.trackIds} />
      ))}
    </div>
  );
}

function SavedPlaylists() {
  const hydrated = useHydrated();
  const favs = useLibrary((s) => s.favoritePlaylists);
  const userPlaylists = useLibrary((s) => s.playlists);
  if (!hydrated || !favs.length) return null;
  const items = favs
    .map((id) => {
      const c = PLAYLIST_MAP.get(id);
      if (c) return { id, title: c.title, subtitle: c.tagline, trackIds: c.trackIds };
      const u = userPlaylists.find((p) => p.id === id);
      return u ? { id, title: u.title, subtitle: pluralize(u.trackIds.length, "song"), trackIds: u.trackIds } : null;
    })
    .filter(Boolean) as Array<{ id: string; title: string; subtitle: string; trackIds: string[] }>;
  if (!items.length) return null;
  return (
    <Reveal className="mb-16">
      <SectionHeader eyebrow="Saved" title="Playlists you love" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((p) => (
          <PlaylistCard key={p.id} {...p} />
        ))}
      </div>
    </Reveal>
  );
}

export function PlaylistsIndex() {
  const [creating, setCreating] = useState(false);
  return (
    <PageContainer>
      <PageHeader eyebrow="Library" title="Playlists" description="Curated rooms from AURA, plus the ones you build yourself — saved on this device." />
      <Reveal className="mb-16">
        <SectionHeader eyebrow="Made by you" title="Your playlists" />
        <UserPlaylistGrid onCreate={() => setCreating(true)} />
      </Reveal>
      <SavedPlaylists />
      <Reveal>
        <SectionHeader eyebrow="Made by AURA" title="Curated playlists" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {PLAYLISTS.map((p) => (
            <PlaylistCard key={p.id} id={p.id} title={p.title} subtitle={`${p.tagline} · ${pluralize(p.trackIds.length, "song")}`} trackIds={p.trackIds} />
          ))}
        </div>
      </Reveal>
      <CreatePlaylistDialog open={creating} onClose={() => setCreating(false)} />
    </PageContainer>
  );
}

export function LibraryOverview() {
  const hydrated = useHydrated();
  const favorites = usePlayer((s) => s.favorites.length);
  const recent = usePlayer((s) => s.recent.length);
  const queue = usePlayer((s) => Math.max(0, s.queue.length - s.index - 1));
  const playlists = useLibrary((s) => s.playlists.length);
  const [creating, setCreating] = useState(false);
  const tiles = [
    { href: "/favorites", label: "Favorites", icon: Heart, detail: hydrated ? pluralize(favorites, "song") : "…" },
    { href: "/playlists", label: "Playlists", icon: ListMusic, detail: hydrated ? `${playlists} yours · ${PLAYLISTS.length} curated` : "…" },
    { href: "/albums", label: "Albums", icon: Disc3, detail: pluralize(ALBUMS.length, "album") },
    { href: "/artists", label: "Artists", icon: Mic2, detail: pluralize(ALL_ARTISTS.length, "artist") },
    { href: "/recent", label: "Recently Played", icon: Clock3, detail: hydrated ? pluralize(recent, "play") : "…" },
    { href: "/queue", label: "Queue", icon: ListOrdered, detail: hydrated ? `${pluralize(queue, "song")} up next` : "…" },
  ];
  return (
    <PageContainer>
      <PageHeader eyebrow="Your collection" title="Library">
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> New playlist
        </Button>
        {AUDIUS_ENABLED && (
          <Link href="/import/spotify">
            <Button variant="glass">Import from Spotify</Button>
          </Link>
        )}
        <Link href="/settings" className="md:hidden">
          <Button variant="glass">
            <Settings size={16} /> Settings
          </Button>
        </Link>
      </PageHeader>
      <div className="mb-16 grid grid-cols-2 gap-3 md:grid-cols-3">
        {tiles.map(({ href, label, icon: Icon, detail }) => (
          <Link key={href} href={href} className="glass-subtle group flex items-center gap-4 rounded-3xl p-4 transition-colors hover:bg-white/[0.06] md:p-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/[0.05] text-lavender-300 transition-transform group-hover:scale-105">
              <Icon size={20} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{label}</span>
              <span className="block truncate text-xs text-silver-500">{detail}</span>
            </span>
          </Link>
        ))}
      </div>
      <Reveal className="mb-16">
        <SectionHeader eyebrow="Made by you" title="Your playlists" />
        <UserPlaylistGrid onCreate={() => setCreating(true)} />
      </Reveal>
      <SavedPlaylists />
      <CreatePlaylistDialog open={creating} onClose={() => setCreating(false)} />
    </PageContainer>
  );
}

export function FavoritesView() {
  const hydrated = useHydrated();
  const favorites = usePlayer((s) => s.favorites);
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Library"
        title="Favorites"
        description={hydrated ? (favorites.length ? `${pluralize(favorites.length, "song")} · ${formatTotal(totalDuration(favorites))}` : undefined) : undefined}
      >
        {hydrated && favorites.length > 0 && (
          <>
            <Button variant="primary" onClick={() => usePlayer.getState().playTracks(favorites, 0, { type: "favorites", label: "Favorites", href: "/favorites" }, { shuffle: false })}>
              Play all
            </Button>
            <Button variant="glass" onClick={() => usePlayer.getState().playTracks(favorites, 0, { type: "favorites", label: "Favorites", href: "/favorites" }, { shuffle: true })}>
              Shuffle
            </Button>
          </>
        )}
      </PageHeader>
      {!hydrated ? (
        <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-14 rounded-2xl" />)}</div>
      ) : favorites.length ? (
        <TrackList trackIds={favorites} context={{ type: "favorites", label: "Favorites", href: "/favorites" }} />
      ) : (
        <EmptyState
          icon={<Heart />}
          title="No favorites yet"
          body="Tap the heart on any song and it will be kept here — even after you close the browser."
          action={
            <Link href="/explore">
              <Button variant="primary">Explore music</Button>
            </Link>
          }
        />
      )}
    </PageContainer>
  );
}

export function RecentView() {
  const hydrated = useHydrated();
  const recent = usePlayer((s) => s.recent);
  const ids = recent.map((r) => r.id);
  const when = useMemo(() => new Map(recent.map((r) => [r.id, r.at])), [recent]);
  return (
    <PageContainer>
      <PageHeader eyebrow="Library" title="Recently Played" description="Your listening history on this device, newest first.">
        {hydrated && recent.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => {
              usePlayer.getState().clearRecent();
              toast("History cleared");
            }}
          >
            <Trash2 size={15} /> Clear history
          </Button>
        )}
      </PageHeader>
      {!hydrated ? (
        <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-14 rounded-2xl" />)}</div>
      ) : ids.length ? (
        <TrackList trackIds={ids} context={{ type: "recent", label: "Recently Played", href: "/recent" }} meta={(id) => (when.get(id) ? relativeTime(when.get(id)!) : undefined)} />
      ) : (
        <EmptyState icon={<Clock3 />} title="No listening history" body="Songs appear here once they start playing." />
      )}
    </PageContainer>
  );
}

type AlbumSort = "newest" | "oldest" | "title" | "artist";

export function AlbumsIndex() {
  const [sort, setSort] = useState<AlbumSort>("newest");
  const sorted = useMemo(() => {
    const list = ALBUMS.slice();
    if (sort === "oldest") list.sort((a, b) => a.year - b.year);
    else if (sort === "title") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "artist") list.sort((a, b) => a.artist.localeCompare(b.artist) || a.year - b.year);
    else list.sort((a, b) => b.year - a.year);
    return list;
  }, [sort]);
  return (
    <PageContainer>
      <PageHeader eyebrow="Library" title="Albums" description={`${pluralize(ALBUMS.length, "album")} in the AURA catalog.`} />
      <div className="mb-8 flex flex-wrap gap-2" role="radiogroup" aria-label="Sort albums">
        {(["newest", "oldest", "title", "artist"] as AlbumSort[]).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={sort === s}
            onClick={() => setSort(s)}
            className={cn("h-9 rounded-full px-4 text-sm capitalize transition-colors", sort === s ? "bg-mist text-ink-950" : "glass-subtle text-silver-300 hover:text-mist")}
          >
            {s === "title" ? "A–Z" : s}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {sorted.map((a) => (
          <AlbumCard key={a.id} id={a.id} />
        ))}
      </div>
    </PageContainer>
  );
}

export function ArtistsIndex() {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const n = normalize(q);
    return ALL_ARTISTS.filter((a) => !n || normalize(`${a.name} ${a.genres.join(" ")}`).includes(n)).sort((a, b) => b.trackIds.length - a.trackIds.length || a.name.localeCompare(b.name));
  }, [q]);
  return (
    <PageContainer>
      <PageHeader eyebrow="Library" title="Artists" description={`${pluralize(ALL_ARTISTS.length, "artist")} — from Mariah to Manila.`} />
      <label className="glass mb-10 flex h-11 max-w-sm items-center rounded-full px-4">
        <span className="sr-only">Filter artists</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter artists or genres" className="w-full bg-transparent text-sm placeholder:text-silver-500 focus:outline-none" />
      </label>
      {list.length ? (
        <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
          {list.map((a) => (
            <ArtistCard key={a.id} id={a.id} />
          ))}
        </div>
      ) : (
        <EmptyState title="No artists match" body={`Nothing found for “${q}”.`} />
      )}
    </PageContainer>
  );
}
