"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { ArtistCard, PlaylistCard } from "@/components/cards/Cards";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { Button, PageHeader, SectionHeader } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { ALL_ARTISTS, GENRES, PLAYLISTS, TRACKS } from "@/lib/catalog";
import { cn, pluralize } from "@/lib/format";
import type { Genre } from "@/lib/types";
import { usePlayer } from "@/store/player";

const DECADES = [
  { id: "1990s", from: 1990, to: 1999 },
  { id: "2000s", from: 2000, to: 2009 },
  { id: "2010s", from: 2010, to: 2019 },
  { id: "2020s", from: 2020, to: 2029 },
];

export function ExploreView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const genreParam = params.get("genre");
  const genre = GENRES.includes(genreParam as Genre) ? (genreParam as Genre) : null;
  const decade = DECADES.find((d) => d.id === params.get("decade")) ?? null;

  const setFilter = (key: "genre" | "decade", value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const tracks = useMemo(
    () =>
      TRACKS.filter((t) => (!genre || t.genres.includes(genre)) && (!decade || (t.year >= decade.from && t.year <= decade.to)))
        .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))
        .map((t) => t.id),
    [genre, decade],
  );
  const label = [genre, decade?.id].filter(Boolean).join(" · ") || "Everything";
  const context = { type: "explore" as const, id: `explore:${label}`, label: `Explore: ${label}`, href: `/explore?${params.toString()}` };
  const artists = useMemo(() => (genre ? ALL_ARTISTS.filter((a) => a.genres.includes(genre)).slice(0, 6) : []), [genre]);

  return (
    <PageContainer>
      <PageHeader eyebrow="Music discovery" title="Explore" description="Filter the whole catalog by genre and era, then play the result as one continuous mix." />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Genre">
        <Chip active={!genre} onClick={() => setFilter("genre", null)}>
          All genres
        </Chip>
        {GENRES.map((g) => (
          <Chip key={g} active={genre === g} onClick={() => setFilter("genre", genre === g ? null : g)}>
            {g}
          </Chip>
        ))}
      </div>
      <div className="mb-12 flex flex-wrap gap-2" role="group" aria-label="Decade">
        <Chip active={!decade} onClick={() => setFilter("decade", null)}>
          Any era
        </Chip>
        {DECADES.map((d) => (
          <Chip key={d.id} active={decade?.id === d.id} onClick={() => setFilter("decade", decade?.id === d.id ? null : d.id)}>
            {d.id}
          </Chip>
        ))}
      </div>

      <section className="mb-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-[11px] uppercase tracking-[0.28em] text-silver-500">{pluralize(tracks.length, "song")}</p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em]">{label}</h2>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" disabled={!tracks.length} onClick={() => usePlayer.getState().playTracks(tracks, 0, context, { shuffle: false })}>
              Play
            </Button>
            <Button variant="glass" disabled={!tracks.length} onClick={() => usePlayer.getState().playTracks(tracks, 0, context, { shuffle: true })}>
              Shuffle
            </Button>
          </div>
        </div>
        {tracks.length ? (
          <TrackList trackIds={tracks} context={context} />
        ) : (
          <p className="glass-subtle rounded-3xl p-8 text-center text-sm text-silver-400">No songs match this combination — try another era.</p>
        )}
      </section>

      {artists.length > 0 && (
        <Reveal className="mb-16">
          <SectionHeader eyebrow={genre ?? ""} title="Artists to know" />
          <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
            {artists.map((a) => (
              <ArtistCard key={a.id} id={a.id} />
            ))}
          </div>
        </Reveal>
      )}

      <Reveal>
        <SectionHeader eyebrow="Moods" title="Curated rooms" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {PLAYLISTS.map((p) => (
            <PlaylistCard key={p.id} id={p.id} title={p.title} subtitle={p.tagline} trackIds={p.trackIds} />
          ))}
        </div>
      </Reveal>
    </PageContainer>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("h-9 rounded-full px-4 text-sm transition-colors", active ? "bg-mist text-ink-950" : "glass-subtle text-silver-300 hover:text-mist")}
    >
      {children}
    </button>
  );
}
