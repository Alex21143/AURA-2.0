"use client";


import Link from "next/link";
import { useEffect, useState } from "react";
import { AlbumCard } from "@/components/cards/Cards";
import { CollectionHeader } from "@/components/collection/CollectionHeader";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { IconButton, SectionHeader } from "@/components/ui/primitives";
import { Reveal } from "@/components/ui/Reveal";
import { albumPalette, artistPalette } from "@/lib/artwork";
import { ALBUM_MAP, ARTIST_MAP, ALL_ARTISTS, getTrack, totalDuration } from "@/lib/catalog";
import { formatTotal, pluralize } from "@/lib/format";
import { useOfficialArtwork, useTrackHighlight } from "@/lib/hooks";
import type { PlayContext } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { useSettings } from "@/store/settings";
import { resolveSource } from "@/lib/preview";
import { toast, useUI } from "@/store/ui";
import { ListEnd, ListPlus } from "lucide-react";
import { ArtistCard } from "@/components/cards/Cards";
import { AlbumArt, ArtistPhoto, ImageCredit } from "@/components/ui/RealArt";
import { AppleDiscography } from "@/components/collection/Discography";
import { APPLE_DISCOGRAPHY_ENABLED } from "@/lib/features";
import { useAlbumArtwork, useArtistPortrait } from "@/lib/imagery";
import { motion } from "framer-motion";

function CollectionActions({ trackIds }: { trackIds: string[] }) {
  return (
    <>
      <IconButton
        label="Add all to queue"
        size="lg"
        className="glass-subtle"
        onClick={() => {
          usePlayer.getState().addToQueue(trackIds);
          toast(`Added ${pluralize(trackIds.length, "song")} to queue`);
        }}
      >
        <ListEnd size={19} />
      </IconButton>
      <IconButton label="Add all to a playlist" size="lg" className="glass-subtle" onClick={() => useUI.getState().openPlaylistPicker(trackIds)}>
        <ListPlus size={19} />
      </IconButton>
    </>
  );
}

export function AlbumView({ id }: { id: string }) {
  const highlight = useTrackHighlight();
  const album = ALBUM_MAP.get(id)!;
  const first = getTrack(album.trackIds[0]);
  const art = useOfficialArtwork(first);
  const albumRec = useAlbumArtwork(id);
  const allowArt = useSettings((s) => s.officialArtwork);
  useEffect(() => {
    // One lookup per album page: fetches the official cover (and warms the preview for instant play).
    if (allowArt && first && first.source.kind === "preview") resolveSource(first).catch(() => undefined);
  }, [allowArt, first]);
  const artist = ARTIST_MAP.get(album.artistId);
  const context: PlayContext = { type: "album", id, label: album.title, href: `/albums/${id}` };
  const more = artist?.albumIds.filter((a) => a !== id) ?? [];
  return (
    <PageContainer>
      <CollectionHeader
        eyebrow={album.year ? `Album · ${album.year}` : "Album"}
        title={album.title}
        meta={
          <>
            <Link href={`/artists/${album.artistId}`} className="tap font-medium text-silver-200 hover:text-mist hover:underline">
              {album.artist}
            </Link>
            {album.year ? (
              <>
                <span className="text-silver-600"> · </span>
                {album.year}
              </>
            ) : null}
            <span className="text-silver-600"> · </span>
            {pluralize(album.trackIds.length, "song")} in AURA, {formatTotal(totalDuration(album.trackIds))}
          </>
        }
        seed={id}
        palette={albumPalette(id)}
        artSrc={art}
        artLabel={art ? undefined : album.title}
        artSublabel={art ? undefined : album.artist}
        trackIds={album.trackIds}
        context={context}
        actions={<CollectionActions trackIds={album.trackIds} />}
        art={<AlbumArt albumId={id} eager px={600} className="aspect-square w-full text-[1.9rem] shadow-[0_50px_100px_-30px_rgba(0,0,0,0.95)]" rounded="rounded-[30px]" />}
        credit={albumRec ? <ImageCredit attribution={albumRec.attribution} url={albumRec.attributionUrl} /> : null}
      />
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
        <TrackList trackIds={album.trackIds} context={context} showAlbum={false} showArtwork={false} highlightId={highlight} />
      </motion.div>
      <p className="mt-4 px-3 text-xs text-silver-600">AURA lists selected songs from this album; the full release may contain more tracks.</p>
      {more.length > 0 && (
        <Reveal className="mt-20">
          <SectionHeader eyebrow="Discography" title={`More by ${album.artist}`} />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {more.map((a) => (
              <AlbumCard key={a} id={a} />
            ))}
          </div>
        </Reveal>
      )}
    </PageContainer>
  );
}

export function ArtistView({ id }: { id: string }) {
  const artist = ARTIST_MAP.get(id)!;
  const context: PlayContext = { type: "artist", id, label: artist.name, href: `/artists/${id}` };
  const related = ALL_ARTISTS.filter((a) => a.id !== id && a.genres.some((g) => artist.genres.includes(g)))
    .sort((a, b) => b.trackIds.length - a.trackIds.length)
    .slice(0, 6);
  const portrait = useArtistPortrait(id);
  // Credit a photo only while it is actually shown (not when it failed and the placeholder is up).
  const [photoState, setPhotoState] = useState<string>("loading");
  const appearsOn = artist.trackIds.filter((t) => getTrack(t)?.artistIds[0] !== id);
  return (
    <PageContainer>
      <CollectionHeader
        eyebrow={`Artist · ${artist.genres.join(" · ")}`}
        title={artist.name}
        description={artist.blurb}
        meta={
          <>
            {pluralize(artist.trackIds.length, "song")}
            <span className="text-silver-600"> · </span>
            {pluralize(artist.albumIds.length, "release")}
          </>
        }
        seed={id}
        palette={artistPalette(id)}
        round
        trackIds={artist.trackIds}
        context={context}
        actions={<CollectionActions trackIds={artist.trackIds} />}
        art={<ArtistPhoto artistId={id} eager px={600} onStateChange={setPhotoState} className="aspect-square w-full shadow-[0_50px_100px_-30px_rgba(0,0,0,0.95)]" />}
        credit={portrait && photoState === "real" ? <ImageCredit attribution={portrait.attribution} url={portrait.attributionUrl} license={portrait.license} licenseUrl={portrait.licenseUrl} /> : null}
      />
      <Reveal className="mb-16">
        <SectionHeader eyebrow="Songs" title="Popular in AURA" />
        <TrackList trackIds={artist.trackIds} context={context} />
        {appearsOn.length > 0 && <p className="mt-3 px-3 text-xs text-silver-600">Includes {pluralize(appearsOn.length, "collaboration")}.</p>}
      </Reveal>
      {artist.albumIds.length > 0 && (
        <Reveal className="mb-16">
          <SectionHeader eyebrow="Playable in AURA" title="Albums & singles in AURA" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {artist.albumIds.map((a) => (
              <AlbumCard key={a} id={a} />
            ))}
          </div>
        </Reveal>
      )}
      {APPLE_DISCOGRAPHY_ENABLED && id !== "aura-studio" && <AppleDiscography artistId={id} artistName={artist.name} />}
      {related.length > 0 && (
        <Reveal>
          <SectionHeader eyebrow="Fans also like" title="Related artists" />
          <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-6">
            {related.map((a) => (
              <ArtistCard key={a.id} id={a.id} />
            ))}
          </div>
        </Reveal>
      )}
    </PageContainer>
  );
}
