"use client";

import { Artwork } from "@/components/ui/Artwork";
import { albumPalette, artistPalette } from "@/lib/artwork";
import { ALBUM_MAP, ARTIST_MAP, getTrack } from "@/lib/catalog";
import { useSettings } from "@/store/settings";
import { useAlbumArtwork, useArtistPortrait, useInView } from "@/lib/imagery";
import { cn } from "@/lib/format";
import { lofiArtFor } from "@/lib/lofiArt";

interface Common {
  className?: string;
  rounded?: string;
  px?: number;
  /** Load immediately instead of waiting until the element scrolls near the viewport. */
  eager?: boolean;
  alt?: string;
}

/** Official album cover (Apple Music) with the generated artwork as placeholder and fallback. */
/** Official album cover (Apple Music) → AURA lo-fi illustration → basic gradient. Pass trackId for song-level art. */
export function AlbumArt({ albumId, trackId, className, rounded, px = 300, eager, alt }: Common & { albumId: string; trackId?: string }) {
  const { ref, seen } = useInView<HTMLDivElement>(eager);
  const rec = useAlbumArtwork(albumId, seen);
  const allowed = useSettings((s) => s.officialArtwork);
  const album = ALBUM_MAP.get(albumId);
  // Audius tracks: the artist's own uploaded artwork (lazy, like everything else).
  const remote = albumId.startsWith("audius:") ? getTrack(trackId ?? albumId) : undefined;
  if (remote)
    return (
      <div ref={ref} className={cn("relative", className)} data-album-art={albumId}>
        <Artwork
          seed={albumId}
          palette={albumPalette(albumId)}
          src={seen && allowed ? (px > 500 ? remote.remote?.artworkLargeUrl : undefined) ?? remote.remote?.artworkUrl : undefined}
          alt={alt ?? `${remote.title} by ${remote.artist} — artwork`}
          lofi={lofiArtFor({ kind: "track", id: remote.id })}
          markLofi
          className="h-full w-full"
          rounded={rounded}
          px={px}
          placeholder={{ kind: "album", title: remote.title }}
        />
      </div>
    );
  return (
    <div ref={ref} className={cn("relative", className)} data-album-art={albumId}>
      <Artwork
        seed={albumId}
        palette={albumPalette(albumId)}
        src={rec?.albumArtworkUrl}
        pending={rec === undefined && seen}
        alt={alt ?? (album ? `${album.title} by ${album.artist} — album cover` : "Album cover")}
        lofi={lofiArtFor(trackId ? { kind: "track", id: trackId } : { kind: "album", id: albumId })}
        markLofi={album?.artistId !== "aura-studio"}
        className="h-full w-full"
        rounded={rounded}
        px={px}
        placeholder={{ kind: "album", title: album?.title }}
      />
    </div>
  );
}

/** Licensed artist photo (bundled or Wikimedia Commons); otherwise AURA art with a portrait silhouette + initials, over the designed artist placeholder. */
export function ArtistPhoto({ artistId, className, rounded = "rounded-full", px = 300, eager, alt, onStateChange }: Common & { artistId: string; onStateChange?: (s: "real" | "aura" | "loading" | "fallback") => void }) {
  const { ref, seen } = useInView<HTMLDivElement>(eager);
  const rec = useArtistPortrait(artistId, seen);
  const artist = ARTIST_MAP.get(artistId);
  return (
    <div ref={ref} className={cn("relative", className)} data-artist-photo={artistId}>
      <Artwork
        seed={artistId}
        palette={artistPalette(artistId)}
        src={rec?.artistPortraitUrl}
        pending={rec === undefined && seen}
        lofi={lofiArtFor({ kind: "artist", id: artistId })}
        alt={alt ?? `${artist?.name ?? "Artist"} photo`}
        className="h-full w-full"
        rounded={rounded}
        px={px}
        position="50% 22%"
        placeholder={{ kind: "artist", name: artist?.name }}
        onStateChange={onStateChange}
      />
    </div>
  );
}

/** Small credit line for real imagery (required by Commons licences, courteous for Apple). */
export function ImageCredit({ attribution, url, license, licenseUrl, className }: { attribution?: string; url?: string; license?: string; licenseUrl?: string; className?: string }) {
  if (!attribution) return null;
  const text = license ? attribution.replace(` · ${license}`, "") : attribution;
  return (
    <p className={cn("text-[11px] leading-snug text-silver-600", className)} data-testid="image-credit">
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="hover:text-silver-300 hover:underline">
          {text}
        </a>
      ) : (
        text
      )}
      {license && (
        <>
          {" · "}
          {licenseUrl ? (
            <a href={licenseUrl} target="_blank" rel="noopener noreferrer license" className="hover:text-silver-300 hover:underline">
              {license}
            </a>
          ) : (
            license
          )}
        </>
      )}
    </p>
  );
}
