"use client";

import { ArrowRight, Clock3, Heart, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlbumCard, ArtistCard, CompactTrackCard, PlaylistCard } from "@/components/cards/Cards";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeader } from "@/components/ui/primitives";
import { FEATURED_ARTIST_IDS, GENRES, PLAYLISTS, TRACKS, TRENDING_TRACK_IDS, playlistArtists } from "@/lib/catalog";
import { paletteFromHue, artworkBackground } from "@/lib/artwork";
import { useHydrated } from "@/lib/hooks";
import { pluralize } from "@/lib/format";
import { usePlayer } from "@/store/player";
import { useSettings } from "@/store/settings";

const RECOMMENDED_ALBUMS = [
  "daniel-caesar-freudian", "mariah-carey-daydream", "the-script-science-and-faith", "lany-malibu-nights",
  "frank-ocean-blonde", "arthur-nery-letters-never-sent", "sza-sos", "john-mayer-continuum",
  "ben-and-ben-limasawa-street", "adele-21", "coldplay-a-rush-of-blood-to-the-head", "giveon-take-time",
];

const GENRE_HUES: Record<string, number> = {
  "R&B": 265, "Contemporary R&B": 285, "Alternative R&B": 30, Soul: 15, Pop: 320, "Pop Rock": 215,
  "Soft Rock": 40, Ballad: 340, Acoustic: 150, OPM: 160, Ambient: 245,
};

function Greeting() {
  const name = useSettings((s) => s.displayName);
  const hydrated = useHydrated();
  const [hello, setHello] = useState("Welcome back");
  useEffect(() => {
    const h = new Date().getHours();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- local time is client-only
    setHello(h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
  }, []);
  return (
    <h1 className="text-[2.7rem] font-semibold leading-[0.95] tracking-[-0.05em] md:text-7xl" suppressHydrationWarning>
      {hello}
      {hydrated && name ? <span className="text-silver-400">, {name}</span> : null}
      <span className="text-lavender-300">.</span>
    </h1>
  );
}

function RecentlyPlayed() {
  const hydrated = useHydrated();
  const recent = usePlayer((s) => s.recent);
  const ids = recent.slice(0, 8).map((r) => r.id);
  if (!hydrated) return <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-[72px] rounded-2xl" />)}</div>;
  if (!ids.length)
    return (
      <div className="glass-subtle flex flex-col items-start gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">Nothing here yet</p>
          <p className="mt-1 text-sm text-silver-400">Songs you play will gather here so you can jump back in.</p>
        </div>
        <Link href="/playlists/start-here" className="inline-flex min-h-6 items-center gap-2 text-sm text-lavender-300 hover:underline">
          Start here <ArrowRight size={14} />
        </Link>
      </div>
    );
  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 xl:grid-cols-4">
      {ids.map((id, i) => (
        <CompactTrackCard key={id} id={id} index={i} trackIds={ids} context={{ type: "recent", label: "Recently Played", href: "/recent" }} />
      ))}
    </div>
  );
}

export function Dashboard() {
  const featured = PLAYLISTS.slice(0, 6);
  const more = PLAYLISTS.slice(6);
  return (
    <PageContainer className="relative md:pt-28">
      <div id="dashboard" className="scroll-mt-24" />
      <Reveal className="mb-16 md:mb-24" shot="street">
        <p className="mb-4 text-[11px] font-medium uppercase tracking-[0.32em] text-lavender-300/80">Your universe</p>
        <Greeting />
        <p className="mt-5 max-w-xl text-base leading-relaxed text-silver-400">
          {pluralize(TRACKS.length, "song")} across R&B, ballads, soft rock and OPM — curated into {PLAYLISTS.length} rooms to get lost in.
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          {[
            { href: "/favorites", label: "Favorites", icon: Heart },
            { href: "/recent", label: "Recently played", icon: Clock3 },
            { href: "/playlists/start-here", label: "Start Here", icon: Sparkles },
          ].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="glass-subtle inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm text-silver-300 transition-colors hover:bg-white/[0.07] hover:text-mist">
              <Icon size={15} /> {label}
            </Link>
          ))}
        </div>
      </Reveal>

      <Reveal className="mb-16 md:mb-24" aria-labelledby="featured-heading" shot="skyline">
        <SectionHeader
          id="featured-heading"
          eyebrow="Curated rooms"
          title="Featured playlists"
          action={
            <Link href="/playlists" className="tap text-sm text-silver-400 hover:text-mist">
              See all
            </Link>
          }
        />
        <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 xl:grid-cols-6">
          {featured.map((p) => (
            <div key={p.id} className="w-[62vw] shrink-0 snap-start sm:w-[40vw] md:w-auto">
              <PlaylistCard id={p.id} title={p.title} subtitle={p.tagline} trackIds={p.trackIds} size="lg" />
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal className="mb-16 md:mb-24" aria-labelledby="recent-heading" shot="balcony">
        <SectionHeader
          id="recent-heading"
          eyebrow="Pick up where you left off"
          title="Recently played"
          action={
            <Link href="/recent" className="tap text-sm text-silver-400 hover:text-mist">
              History
            </Link>
          }
        />
        <RecentlyPlayed />
      </Reveal>

      <div className="mb-16 grid gap-16 md:mb-24 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:gap-12">
        <Reveal aria-labelledby="trending-heading" shot="wires">
          <SectionHeader id="trending-heading" eyebrow="This week in AURA" title="Trending tracks" />
          <TrackList trackIds={TRENDING_TRACK_IDS} context={{ type: "explore", id: "trending", label: "Trending tracks", href: "/" }} showAlbum={false} />
        </Reveal>
        <Reveal aria-labelledby="artists-heading" delay={0.1}>
          <SectionHeader
            id="artists-heading"
            eyebrow="In heavy rotation"
            title="Favorite artists"
            action={
              <Link href="/artists" className="tap text-sm text-silver-400 hover:text-mist">
                All artists
              </Link>
            }
          />
          <div className="grid grid-cols-3 gap-x-4 gap-y-7">
            {FEATURED_ARTIST_IDS.slice(0, 9).map((id) => (
              <ArtistCard key={id} id={id} />
            ))}
          </div>
        </Reveal>
      </div>

      <Reveal className="mb-16 md:mb-24" aria-labelledby="albums-heading" shot="covers">
        <SectionHeader
          id="albums-heading"
          eyebrow="Front to back"
          title="Recommended albums"
          action={
            <Link href="/albums" className="text-sm text-silver-400 hover:text-mist">
              Browse albums
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {RECOMMENDED_ALBUMS.map((id) => (
            <AlbumCard key={id} id={id} />
          ))}
        </div>
      </Reveal>

      <Reveal className="mb-16 md:mb-24" aria-labelledby="discover-heading" shot="skyline">
        <SectionHeader id="discover-heading" eyebrow="Music discovery" title="Find your next mood" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {GENRES.map((g) => {
            const count = TRACKS.filter((t) => t.genres.includes(g)).length;
            return (
              <Link
                key={g}
                href={`/explore?genre=${encodeURIComponent(g)}`}
                className="group relative flex h-28 items-end overflow-hidden rounded-3xl p-4 ring-1 ring-inset ring-white/[0.07] transition-transform duration-500 hover:-translate-y-1 md:h-32"
                style={{ background: artworkBackground(g, paletteFromHue(GENRE_HUES[g] ?? 260)) }}
              >
                <span className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                <span className="relative">
                  <span className="block text-lg font-semibold tracking-tight">{g}</span>
                  <span className="text-xs text-white/60">{pluralize(count, "song")}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </Reveal>

      <Reveal aria-labelledby="more-heading" shot="street">
        <SectionHeader id="more-heading" eyebrow="More rooms" title="Collections" />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {more.map((p) => (
            <PlaylistCard key={p.id} id={p.id} title={p.title} subtitle={playlistArtists(p.trackIds, 3).join(", ")} trackIds={p.trackIds} />
          ))}
        </div>
      </Reveal>
    </PageContainer>
  );
}
