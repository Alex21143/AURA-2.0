"use client";

import { Play } from "lucide-react";
import { AlbumCard, ArtistCard, PlaylistCard } from "@/components/cards/Cards";
import { RemoteTrackCard } from "@/components/discover/AudiusShelf";
import { ALBUMS, ALL_ARTISTS, LIBRARY_ORDER, PLAYLISTS, TRACKS } from "@/lib/catalog";
import type { PlayContext } from "@/lib/types";
import { usePlayer } from "@/store/player";

const ORDERED = LIBRARY_ORDER;

function Shelf({ id, title, sub, children, playIds, context }: { id: string; title: string; sub?: string; children: React.ReactNode; playIds?: string[]; context?: PlayContext }) {
  return (
    <section aria-labelledby={`shelf-${id}`} className="mb-12" data-testid="library-shelf" data-shelf={id}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 id={`shelf-${id}`} className="text-xl font-semibold tracking-[-0.02em] text-mist md:text-2xl">
            {title}
          </h3>
          {sub && <p className="mt-1 text-xs text-silver-400">{sub}</p>}
        </div>
        {playIds && context && playIds.length > 0 && (
          <button
            type="button"
            onClick={() => usePlayer.getState().playTracks(playIds, 0, context)}
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-white/12 px-4 text-sm text-mist hover:bg-white/[0.06]"
            aria-label={`Play all ${title}`}
          >
            <Play size={14} fill="currentColor" /> Play
          </button>
        )}
      </div>
      <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:-mx-0 md:px-0">{children}</ul>
    </section>
  );
}

function SongShelf({ id, title, sub, ids }: { id: string; title: string; sub?: string; ids: string[] }) {
  const context: PlayContext = { type: "explore", id, label: title, href: "/" };
  return (
    <Shelf id={id} title={title} sub={sub} playIds={ids} context={context}>
      {ids.map((t, i) => (
        <RemoteTrackCard key={t} id={t} ids={ids} context={context} index={i} />
      ))}
    </Shelf>
  );
}

/** Shelves for each place of the home journey, all from your own library. */
export function LibraryShelves({ place }: { place: "city" | "bridge" | "ocean" | "rooftop" | "garden" }) {
  if (place === "city") return <SongShelf id="start" title="Start here" sub={`${TRACKS.length} songs in your library · full length`} ids={ORDERED.slice(0, 20)} />;
  if (place === "bridge")
    return PLAYLISTS.length ? (
      <Shelf id="playlists" title="Playlists" sub="Made from your library">
        {PLAYLISTS.map((p) => (
          <li key={p.id} className="w-[180px] shrink-0 snap-start md:w-[200px]">
            <PlaylistCard id={p.id} title={p.title} subtitle={p.tagline} trackIds={p.trackIds} />
          </li>
        ))}
      </Shelf>
    ) : (
      <SongShelf id="more" title="More from your library" ids={ORDERED.slice(20, 40)} />
    );
  if (place === "ocean")
    return (
      <Shelf id="artists" title="Artists" sub={`${ALL_ARTISTS.length} in your library`}>
        {ALL_ARTISTS.map((a) => (
          <li key={a.id} className="w-[150px] shrink-0 snap-start md:w-[170px]">
            <ArtistCard id={a.id} />
          </li>
        ))}
      </Shelf>
    );
  if (place === "rooftop")
    return (
      <Shelf id="albums" title="Albums" sub="Albums with more than one of your songs, then the rest">
        {[...ALBUMS]
          .sort((a, b) => b.trackIds.length - a.trackIds.length)
          .slice(0, 24)
          .map((a) => (
            <li key={a.id} className="w-[170px] shrink-0 snap-start md:w-[190px]">
              <AlbumCard id={a.id} />
            </li>
          ))}
      </Shelf>
    );
  return <SongShelf id="deeper" title="Deeper in your library" ids={ORDERED.slice(20, 44)} />;
}
