"use client";

import { AlbumArt, ArtistPhoto } from "@/components/ui/RealArt";
import { sizedImage, useAlbumArtwork, useArtistPortrait } from "@/lib/imagery";
import { lofiArtFor } from "@/lib/lofiArt";

import { motion } from "framer-motion";
import { Pause, Play } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { Artwork } from "@/components/ui/Artwork";
import { CinematicLink } from "@/components/ui/CinematicLink";
import { Magnetic } from "@/components/ui/Magnetic";
import { TiltCard } from "@/components/ui/TiltCard";
import { albumPalette, artistPalette, playlistPalette } from "@/lib/artwork";
import { ALBUM_MAP, ARTIST_MAP, PLAYLIST_MAP, getTrack } from "@/lib/catalog";
import { cn, pluralize } from "@/lib/format";
import type { PlayContext } from "@/lib/types";
import { usePlayer } from "@/store/player";

function useCollectionPlaying(contextType: PlayContext["type"], id: string) {
  return usePlayer((s) => s.playing && s.context?.type === contextType && s.context?.id === id);
}

function HoverPlay({ trackIds, context, playing }: { trackIds: string[]; context: PlayContext; playing: boolean }) {
  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const s = usePlayer.getState();
    if (s.context?.type === context.type && s.context?.id === context.id && s.queue.length) s.togglePlay();
    else s.playTracks(trackIds, 0, context);
  };
  return (
    // Overlay sized to the square artwork so the button sits in its corner without nesting inside the link.
    <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
    <div className={cn("pointer-events-auto absolute bottom-3 right-3 z-10 transition-all duration-300", playing ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100")}>
      <Magnetic strength={0.35}>
        <motion.button
          type="button"
          onClick={onClick}
          aria-label={playing ? `Pause ${context.label}` : `Play ${context.label}`}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          disabled={!trackIds.length}
          className="grid h-12 w-12 place-items-center rounded-full bg-mist text-ink-950 shadow-[0_12px_30px_-6px_rgba(0,0,0,0.7)] disabled:opacity-40"
        >
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}
        </motion.button>
      </Magnetic>
    </div>
    </div>
  );
}

export function PlaylistCard({
  id,
  title,
  subtitle,
  trackIds,
  size = "md",
}: {
  id: string;
  title: string;
  subtitle: string;
  trackIds: string[];
  size?: "md" | "lg";
}) {
  const palette = playlistPalette(id);
  const curated = PLAYLIST_MAP.get(id);
  const context: PlayContext = { type: "playlist", id, label: title, href: `/playlists/${id}` };
  const playing = useCollectionPlaying("playlist", id);
  return (
    <TiltCard className="rounded-[26px]">
      <div className="group relative">
        <CinematicLink href={`/playlists/${id}`} seed={id} palette={palette} className="block rounded-[26px] focus-visible:outline-offset-4">
          <div data-cinematic-source className="relative">
            <Artwork
              lofi={lofiArtFor({ kind: "playlist", id })}
              seed={id}
              palette={palette}
              alt=""
              label={title}
              sublabel={curated ? "AURA" : "Your playlist"}
              className={cn("aspect-square w-full shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]", size === "lg" ? "text-[1.65rem]" : "text-[1.15rem]")}
              rounded="rounded-[26px]"
            />
          </div>
          <div className="px-1 pt-3.5">
            <p className="truncate text-[15px] font-medium tracking-tight text-mist">{title}</p>
            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-silver-500">{subtitle}</p>
          </div>
        </CinematicLink>
        <HoverPlay trackIds={trackIds} context={context} playing={playing} />
      </div>
    </TiltCard>
  );
}

export function AlbumCard({ id }: { id: string }) {
  const album = ALBUM_MAP.get(id);
  const playing = useCollectionPlaying("album", id);
  const art = useAlbumArtwork(id, false);
  if (!album) return null;
  const palette = albumPalette(id);
  const context: PlayContext = { type: "album", id, label: album.title, href: `/albums/${id}` };
  return (
    <TiltCard className="rounded-3xl">
      <div className="group relative">
        <CinematicLink href={`/albums/${id}`} seed={id} palette={palette} imageUrl={art?.albumArtworkUrl ? sizedImage(art.albumArtworkUrl, 600) : undefined} className="block rounded-3xl">
          <div data-cinematic-source>
            <AlbumArt albumId={id} alt="" className="aspect-square w-full text-[1rem] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]" rounded="rounded-3xl" />
          </div>
          <div className="px-1 pt-3">
            <p className="truncate text-[15px] font-medium tracking-tight">{album.title}</p>
            <p className="truncate text-[13px] text-silver-500">
              <span className="sr-only">by </span>
              {album.artist}
              {album.year ? ` · ${album.year}` : ""}
            </p>
          </div>
        </CinematicLink>
        <HoverPlay trackIds={album.trackIds} context={context} playing={playing} />
      </div>
    </TiltCard>
  );
}

export function ArtistCard({ id }: { id: string }) {
  const artist = ARTIST_MAP.get(id);
  const photo = useArtistPortrait(id, false);
  if (!artist) return null;
  const palette = artistPalette(id);
  return (
    <TiltCard className="rounded-full" max={10}>
      <CinematicLink href={`/artists/${id}`} seed={id} palette={palette} imageUrl={photo?.artistPortraitUrl} className="group block text-center">
        <div data-cinematic-source className="relative mx-auto aspect-square w-full overflow-hidden rounded-full">
          <ArtistPhoto artistId={id} alt="" className="h-full w-full" />
        </div>
        <p className="mt-3 truncate text-[15px] font-medium tracking-tight">{artist.name}</p>
        <p className="text-[12px] text-silver-500">{pluralize(artist.trackIds.length, "song")}</p>
      </CinematicLink>
    </TiltCard>
  );
}

export function CompactTrackCard({ id, index, trackIds, context }: { id: string; index: number; trackIds: string[]; context: PlayContext }) {
  const playing = usePlayer((s) => s.playing && s.queue[s.index] === id);
  const t = getTrack(id);
  if (!t) return null;
  return (
    <div className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/[0.05]">
      <button
        type="button"
        aria-label={playing ? `Pause ${t.title}` : `Play ${t.title} by ${t.artist}`}
        onClick={() => {
          const s = usePlayer.getState();
          if (s.queue[s.index] === id) s.togglePlay();
          else s.playTracks(trackIds, index, context);
        }}
        className="relative shrink-0 overflow-hidden rounded-xl"
      >
        <AlbumArt albumId={t.albumId} trackId={t.id} alt="" className="h-14 w-14" rounded="rounded-xl" px={112} />
        <span className={cn("absolute inset-0 grid place-items-center bg-black/45 transition-opacity", playing ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </span>
      </button>
      <div className="min-w-0">
        <p className={cn("truncate text-sm font-medium", playing && "text-lavender-200")}>{t.title}</p>
        <Link href={`/artists/${t.artistIds[0]}`} className="block truncate text-xs text-silver-500 hover:text-mist">
          {t.artist}
        </Link>
      </div>
    </div>
  );
}
