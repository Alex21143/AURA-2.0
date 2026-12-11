"use client";

import { AlbumArt } from "@/components/ui/RealArt";

import { Clock3, Play } from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useRef } from "react";
import { Equalizer } from "@/components/ui/primitives";
import { FavoriteButton } from "@/components/player/controls";
import { TrackMenu } from "@/components/tracks/TrackMenu";
import { getTrack } from "@/lib/catalog";
import { cn, formatTime } from "@/lib/format";
import { artistHref } from "@/lib/links";
import type { PlayContext, Track } from "@/lib/types";
import { usePlayer } from "@/store/player";
import { playableDuration, playbackFor } from "@/lib/playback";
import { useSettings } from "@/store/settings";

interface TrackListProps {
  trackIds: string[];
  context: PlayContext;
  showAlbum?: boolean;
  showArtwork?: boolean;
  /** When set, rows offer "Remove from this playlist" (user playlists). */
  editablePlaylistId?: string;
  highlightId?: string | null;
  meta?: (id: string) => string | undefined;
}

const Row = memo(function Row({
  id,
  index,
  trackIds,
  context,
  showAlbum,
  showArtwork,
  editablePlaylistId,
  highlight,
  meta,
}: {
  id: string;
  index: number;
  trackIds: string[];
  context: PlayContext;
  showAlbum: boolean;
  showArtwork: boolean;
  editablePlaylistId?: string;
  highlight: boolean;
  meta?: string;
}) {
  const t = getTrack(id);
  const active = usePlayer((s) => s.queue[s.index] === id);
  const playing = usePlayer((s) => s.playing && s.queue[s.index] === id);
  const markedUnavailable = usePlayer((s) => !!s.unavailable[id]);
  useSettings((s) => s.previews); // re-render when the previews setting changes or loads (lib/playback reads it)
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlight]);

  if (!t) return null;
  const unavailable = markedUnavailable || !!t.remote?.unavailable;

  const play = () => {
    const s = usePlayer.getState();
    if (s.queue[s.index] === id) s.togglePlay();
    else s.playTracks(trackIds, index, context);
  };

  return (
    <li
      ref={ref}
      data-testid="track-row"
      data-track-id={id}
      data-current={active || undefined}
      className={cn(
        "group grid items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors md:gap-4 md:px-3",
        showAlbum ? "grid-cols-[28px_minmax(0,1fr)_auto] md:grid-cols-[28px_minmax(0,1.4fr)_minmax(0,1fr)_auto]" : "grid-cols-[28px_minmax(0,1fr)_auto]",
        active ? "bg-white/[0.06]" : "hover:bg-white/[0.04]",
        highlight && "ring-1 ring-lavender-300/40",
        unavailable && "opacity-60",
      )}
      onDoubleClick={play}
    >
      <button
        type="button"
        onClick={play}
        aria-label={`${index + 1}. ${playing ? `Pause ${t.title}` : `Play ${t.title} by ${t.artist}`}`}
        className="relative grid h-8 w-7 place-items-center text-sm tabular-nums text-silver-500"
      >
        <span className={cn("transition-opacity group-hover:opacity-0 group-focus-within:opacity-0", active && "opacity-0")}>{index + 1}</span>
        {active && !playing && <Play size={14} fill="currentColor" className="absolute text-lavender-300 group-hover:opacity-0" />}
        {playing && <Equalizer playing className="absolute group-hover:opacity-0" />}
        <Play size={14} fill="currentColor" className="absolute text-mist opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
      </button>

      <div className="flex min-w-0 items-center gap-3">
        {showArtwork && <AlbumArt albumId={t.albumId} trackId={t.id} alt="" className="h-10 w-10 shrink-0" rounded="rounded-xl" px={80} />}
        <div className="min-w-0">
          <button type="button" onClick={play} className={cn("block min-h-6 max-w-full truncate text-left text-[15px] tracking-tight", active ? "text-lavender-200" : "text-mist")}>
            {t.title}
          </button>
          <p className="truncate text-[13px] text-silver-500">
            {unavailable && <span className="mr-2 rounded-full bg-rose-400/10 px-1.5 py-px text-[10px] font-medium text-rose-200">Playback unavailable</span>}
            <SourceBadge track={t} />
            {t.artistIds.map((aid, i) => (
              <span key={aid}>
                {i > 0 && (i === t.artistIds.length - 1 ? " & " : ", ")}
                <Link href={artistHref(aid)} className="tap hover:text-mist hover:underline">
                  {t.artist.split(/, | & /)[i] ?? aid}
                </Link>
              </span>
            ))}
            {meta && <span className="text-silver-600"> · {meta}</span>}
          </p>
        </div>
      </div>

      {showAlbum &&
        (t.remote ? (
          <a href={t.remote.permalink} target="_blank" rel="noopener noreferrer" className="hidden truncate text-[13px] text-silver-500 hover:text-mist hover:underline md:block">
            On Audius ↗
          </a>
        ) : (
          <Link href={`/albums/${t.albumId}`} className="hidden truncate text-[13px] text-silver-500 hover:text-mist hover:underline md:block">
            {t.album}
          </Link>
        ))}

      <div className="flex items-center gap-0.5">
        <FavoriteButton trackId={id} size="sm" className="opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 md:aria-pressed:opacity-100" />
        <span className="hidden w-12 text-right font-mono text-[12px] tabular-nums text-silver-500 sm:block" title={playbackFor(t).kind === "preview" ? "30-second preview" : undefined}>{playbackFor(t).kind === "unavailable" ? "—" : formatTime(playableDuration(t))}</span>
        <TrackMenu trackId={id} playlistId={editablePlaylistId} playlistIndex={editablePlaylistId ? index : undefined} />
      </div>
    </li>
  );
});

/** Where the audio comes from, stated plainly: full-length (AURA / Audius) or a 30-second preview. */
export function SourceBadge({ track, className }: { track: Track; className?: string }) {
  const pb = playbackFor(track);
  if (pb.kind === "unavailable")
    return (
      <span data-testid="badge-unavailable" title={pb.reason} className="shrink-0 rounded-full border border-white/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.12em] text-silver-500">
        Unavailable
      </span>
    );
  if (pb.kind === "preview")
    return (
      <span data-testid="badge-preview" title="Only a 30-second preview is available in AURA" className={cn("mr-2 rounded-full border border-white/12 px-1.5 py-px text-[10px] font-medium text-silver-300", className)}>
        Preview
      </span>
    );
  return (
    <span data-testid="badge-full" title={pb.provider === "audius" ? "Full-length track streamed from Audius" : pb.provider === "youtube" ? "Full-length, plays in YouTube's player" : "Full-length, from your music library"} className={cn("mr-2 rounded-full border border-lavender-300/25 px-1.5 py-px text-[10px] font-medium text-lavender-300", className)}>
      Full track
    </span>
  );
}

export function TrackList({ trackIds, context, showAlbum = true, showArtwork = true, editablePlaylistId, highlightId, meta }: TrackListProps) {
  return (
    <div>
      <div
        className={cn(
          "mb-2 hidden items-center gap-4 border-b border-white/[0.06] px-3 pb-2 text-[11px] uppercase tracking-[0.2em] text-silver-600 md:grid",
          showAlbum ? "grid-cols-[28px_minmax(0,1.4fr)_minmax(0,1fr)_auto]" : "grid-cols-[28px_minmax(0,1fr)_auto]",
        )}
      >
        <span className="text-center">#</span>
        <span>Title</span>
        {showAlbum && <span>Album</span>}
        <span className="flex w-[132px] justify-end pr-11">
          <Clock3 size={13} aria-label="Duration" />
        </span>
      </div>
      <ol className="space-y-0.5" aria-label="Tracks">
        {trackIds.map((id, i) => (
          <Row
            key={`${id}-${i}`}
            id={id}
            index={i}
            trackIds={trackIds}
            context={context}
            showAlbum={showAlbum}
            showArtwork={showArtwork}
            editablePlaylistId={editablePlaylistId}
            highlight={highlightId === id}
            meta={meta?.(id)}
          />
        ))}
      </ol>
    </div>
  );
}
