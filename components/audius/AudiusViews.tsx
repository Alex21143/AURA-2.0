"use client";

import { BadgeCheck, ExternalLink, Play } from "lucide-react";
import { RemoteError } from "@/components/discover/AudiusShelf";
import { RemoteImage } from "@/components/discover/RemoteCards";
import { PageContainer } from "@/components/shell/AppShell";
import { TrackList } from "@/components/tracks/TrackList";
import { AudiusDiscography } from "@/components/collection/Discography";
import { fetchArtist, fetchPlaylist, useRemote } from "@/lib/audius/client";
import { getTrack } from "@/lib/catalog";
const formatCount = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
import { usePlayer } from "@/store/player";

const playable = (ids: string[]) => ids.filter((id) => !getTrack(id)?.remote?.unavailable);

function Header({ image, round, eyebrow, title, name, sub, link, onPlay, canPlay }: { image?: string; round?: boolean; eyebrow: string; title: React.ReactNode; name: string; sub: React.ReactNode; link: string; onPlay: () => void; canPlay: boolean }) {
  return (
    <header className="flex flex-col gap-6 pb-8 pt-6 md:flex-row md:items-end">
      <RemoteImage src={image} alt="" round={round} kind={round ? "artist" : "album"} name={name} className="aspect-square w-44 shrink-0 shadow-2xl md:w-56" />
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.3em] text-lavender-300">{eyebrow}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.04em] text-mist md:text-6xl">{title}</h1>
        <div className="mt-3 text-sm text-silver-300">{sub}</div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" disabled={!canPlay} onClick={onPlay} className="inline-flex h-12 items-center gap-2 rounded-full bg-mist px-6 text-sm font-medium text-ink-950 disabled:opacity-40">
            <Play size={16} fill="currentColor" /> Play
          </button>
          <a href={link} target="_blank" rel="noopener noreferrer" className="glass-subtle inline-flex h-12 items-center gap-2 rounded-full px-5 text-sm text-mist">
            Open on Audius <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </header>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-6 pb-8 pt-6 md:flex-row md:items-end" aria-busy="true" aria-label="Loading">
      <div className="aspect-square w-44 animate-pulse rounded-2xl bg-white/[0.06] md:w-56" />
      <div className="flex-1 space-y-3">
        <div className="h-4 w-32 animate-pulse rounded bg-white/[0.06]" />
        <div className="h-10 w-2/3 animate-pulse rounded bg-white/[0.06]" />
      </div>
    </div>
  );
}

export function AudiusArtistView({ id }: { id: string }) {
  const res = useRemote(`artist:${id}`, () => fetchArtist(id));
  const data = res.status === "ready" ? res.data : null;
  return (
    <PageContainer>
      {res.status === "error" ? (
        <div className="pt-10">
          <RemoteError kind={res.error} onRetry={res.retry} />
        </div>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Header
            image={data.artist.pictureUrl}
            round
            name={data.artist.name}
            eyebrow="Artist on Audius"
            title={
              <span className="inline-flex items-center gap-2">
                {data.artist.name}
                {data.artist.verified && <BadgeCheck className="text-lavender-300" aria-label="Verified on Audius" />}
              </span>
            }
            sub={
              <>
                @{data.artist.handle}
                {typeof data.artist.followers === "number" && <> · {formatCount(data.artist.followers)} followers on Audius</>}
                {data.artist.location && <> · {data.artist.location}</>}
                {data.artist.bio && <p className="mt-2 line-clamp-3 max-w-2xl text-silver-400">{data.artist.bio}</p>}
              </>
            }
            link={data.artist.permalink}
            canPlay={playable(data.tracks.trackIds).length > 0}
            onPlay={() => usePlayer.getState().playTracks(playable(data.tracks.trackIds), 0, { type: "artist", id: data.artist.id, label: data.artist.name, href: `/audius/artist/${id}` })}
          />
          <h2 className="mb-4 text-xl font-semibold text-mist">Most played</h2>
          {data.tracks.trackIds.length ? (
            <TrackList trackIds={data.tracks.trackIds} context={{ type: "artist", id: data.artist.id, label: data.artist.name, href: `/audius/artist/${id}` }} />
          ) : (
            <p className="text-sm text-silver-400">No public tracks yet.</p>
          )}
          <AudiusDiscography id={id} name={data.artist.name} />
        </>
      )}
    </PageContainer>
  );
}

export function AudiusPlaylistView({ id }: { id: string }) {
  const res = useRemote(`playlist:${id}`, () => fetchPlaylist(id));
  const data = res.status === "ready" ? res.data : null;
  return (
    <PageContainer>
      {res.status === "error" ? (
        <div className="pt-10">
          <RemoteError kind={res.error} onRetry={res.retry} />
        </div>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Header
            image={data.playlist.artworkUrl}
            name={data.playlist.title}
            eyebrow={data.playlist.isAlbum ? "Album on Audius" : "Playlist on Audius"}
            title={data.playlist.title}
            sub={
              <>
                {data.playlist.owner} · {data.trackIds.length} tracks
                {data.playlist.description && <p className="mt-2 line-clamp-3 max-w-2xl text-silver-400">{data.playlist.description}</p>}
              </>
            }
            link={data.playlist.permalink}
            canPlay={playable(data.trackIds).length > 0}
            onPlay={() => usePlayer.getState().playTracks(playable(data.trackIds), 0, { type: "playlist", id: data.playlist.id, label: data.playlist.title, href: `/audius/playlist/${id}` })}
          />
          {data.trackIds.length ? (
            <TrackList trackIds={data.trackIds} context={{ type: "playlist", id: data.playlist.id, label: data.playlist.title, href: `/audius/playlist/${id}` }} />
          ) : (
            <p className="text-sm text-silver-400">This playlist is empty.</p>
          )}
        </>
      )}
    </PageContainer>
  );
}
