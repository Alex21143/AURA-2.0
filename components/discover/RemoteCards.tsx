"use client";

import { BadgeCheck, ListMusic } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AlbumPlaceholder, ArtistPlaceholder } from "@/components/ui/Placeholders";
import type { RemoteArtistDTO, RemotePlaylistDTO } from "@/lib/audius/types";
import { cn } from "@/lib/format";

/**
 * Audius image (served same-origin by /api/audius/art) over AURA's designed placeholder: the
 * placeholder is always underneath, so a missing or broken image never leaves a blank box or a
 * broken-image icon. `data-image-state` = loading | real | placeholder.
 */
function Img({ src, alt, round, className, kind = "album", name }: { src?: string; alt: string; round?: boolean; className?: string; kind?: "artist" | "album"; name?: string }) {
  const [state, setState] = useState<"loading" | "real" | "placeholder">(src ? "loading" : "placeholder");
  const seed = name ?? src ?? alt;
  return (
    <div className={cn("relative isolate overflow-hidden bg-ink-900", round ? "rounded-full" : "rounded-2xl", className)} data-image-state={state} data-placeholder-kind={kind}>
      {/* Cards already print the title underneath; the placeholder carries only the artwork. */}
      {kind === "artist" ? <ArtistPlaceholder name={name} seed={seed} /> : <AlbumPlaceholder seed={seed} />}
      {src && state !== "placeholder" && (
        // eslint-disable-next-line @next/next/no-img-element -- same-origin artwork route, already sized
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          ref={(el) => {
            if (el?.complete) setState(el.naturalWidth > 0 ? "real" : "placeholder");
          }}
          onLoad={() => setState("real")}
          onError={() => setState("placeholder")}
          className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-500", state === "real" ? "opacity-100" : "opacity-0")}
        />
      )}
    </div>
  );
}

export function RemoteArtistCard({ artist }: { artist: RemoteArtistDTO }) {
  return (
    <Link href={`/audius/artist/${artist.providerId}`} className="group block text-center" data-testid="remote-artist">
      <Img src={artist.pictureUrl} alt="" round kind="artist" name={artist.name} className="mx-auto aspect-square w-full max-w-[150px] transition-transform group-hover:scale-[1.03]" />
      <p className="mt-3 flex items-center justify-center gap-1 truncate text-sm font-medium text-mist">
        <span className="truncate">{artist.name}</span>
        {artist.verified && <BadgeCheck size={14} className="shrink-0 text-lavender-300" aria-label="Verified on Audius" />}
      </p>
      <p className="truncate text-xs text-silver-400">@{artist.handle}</p>
    </Link>
  );
}

export function RemotePlaylistCard({ playlist }: { playlist: RemotePlaylistDTO }) {
  return (
    <Link href={`/audius/playlist/${playlist.providerId}`} className="group block" data-testid="remote-playlist">
      <Img src={playlist.artworkUrl} alt="" kind="album" name={playlist.title} className="aspect-square w-full transition-transform group-hover:scale-[1.02]" />
      <p className="mt-3 flex items-center gap-1.5 truncate text-sm font-medium text-mist">
        <ListMusic size={13} className="shrink-0 text-silver-400" />
        <span className="truncate">{playlist.title}</span>
      </p>
      <p className="truncate text-xs text-silver-400">
        {playlist.isAlbum ? "Album" : "Playlist"} · {playlist.owner}
      </p>
    </Link>
  );
}

export { Img as RemoteImage };
