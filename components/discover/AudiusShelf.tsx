"use client";

import { AlertCircle, ExternalLink, Pause, Play, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FavoriteButton } from "@/components/player/controls";
import { TrackMenu } from "@/components/tracks/TrackMenu";
import { AlbumArt } from "@/components/ui/RealArt";
import { Equalizer } from "@/components/ui/primitives";
import { fetchShelf, remoteErrorText, useRemote, type TrackPage } from "@/lib/audius/client";
import { getTrack } from "@/lib/catalog";
import { cn, formatTime } from "@/lib/format";
import { artistHref } from "@/lib/links";
import type { PlayContext } from "@/lib/types";
import { usePlayer } from "@/store/player";

const REASON: Record<string, string> = {
  gated: "Gated by the artist",
  deleted: "Removed",
  "not-streamable": "Not streamable",
  restricted: "Not available in AURA",
  unavailable: "Unavailable",
};

/** One Audius track as a card: artwork, title, artist, real duration, and play / like / menu. */
export function RemoteTrackCard({ id, ids, context, index }: { id: string; ids: string[]; context: PlayContext; index: number }) {
  const t = getTrack(id);
  const active = usePlayer((s) => s.queue[s.index] === id);
  const playing = usePlayer((s) => s.playing && s.queue[s.index] === id);
  if (!t) return null;
  const blocked = t.remote?.unavailable;
  const play = () => {
    const s = usePlayer.getState();
    if (active) return s.togglePlay();
    const playable = ids.filter((x) => !getTrack(x)?.remote?.unavailable);
    s.playTracks(playable, Math.max(0, playable.indexOf(id)), context);
  };
  return (
    <li className="group relative w-[164px] shrink-0 snap-start md:w-[184px]" data-testid="remote-track" data-track-id={id} data-playable={!blocked}>
      <div className="relative">
        <AlbumArt albumId={t.albumId} trackId={t.id} alt="" className="aspect-square w-full" rounded="rounded-2xl" px={200} />
        {!blocked ? (
          <button
            type="button"
            onClick={play}
            aria-label={`${playing ? "Pause" : "Play"} ${t.title} by ${t.artist}`}
            className={cn(
              "absolute bottom-2 right-2 grid h-11 w-11 place-items-center rounded-full bg-mist text-ink-950 shadow-lg transition-all focus-visible:opacity-100",
              active ? "opacity-100" : "translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 max-md:translate-y-0 max-md:opacity-100",
            )}
          >
            {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="translate-x-px" />}
          </button>
        ) : (
          <span className="absolute inset-x-2 bottom-2 rounded-full bg-black/55 px-2 py-1 text-center text-[10px] font-medium text-rose-100 backdrop-blur-sm">{REASON[blocked] ?? "Unavailable"}</span>
        )}
        {playing && <Equalizer playing className="absolute left-2 top-2" />}
      </div>
      <div className="mt-2.5 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm font-medium", active ? "text-lavender-200" : "text-mist")} title={t.title}>
            {index + 1 <= 3 && context.id === "trending" ? <span className="mr-1 text-silver-500">{index + 1}.</span> : null}
            {t.title}
          </p>
          <p className="truncate text-[13px] text-silver-400">
            <Link href={artistHref(t.artistIds[0])} className="tap hover:text-mist hover:underline">
              {t.artist}
            </Link>
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-silver-500">
            <span className="rounded-full border border-lavender-300/25 px-1.5 text-[10px] text-lavender-300">Full track</span>
            <span className="font-mono tabular-nums">{formatTime(t.duration)}</span>
            {t.genres[0] && <span className="truncate">· {t.genres[0]}</span>}
          </p>
        </div>
        <div className="-mr-1 flex flex-col items-center opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <FavoriteButton trackId={id} size="sm" />
          <TrackMenu trackId={id} />
        </div>
      </div>
    </li>
  );
}

export function ShelfSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="flex gap-4 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="w-[164px] shrink-0 md:w-[184px]">
          <div className="aspect-square animate-pulse rounded-2xl bg-white/[0.06]" />
          <div className="mt-3 h-3 w-3/4 animate-pulse rounded bg-white/[0.06]" />
          <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
        </li>
      ))}
    </ul>
  );
}

export function RemoteError({ kind, onRetry, compact }: { kind: keyof typeof remoteErrorText; onRetry: () => void; compact?: boolean }) {
  return (
    <div role="status" className={cn("glass-subtle flex items-center gap-3 rounded-2xl text-sm text-silver-300", compact ? "px-3 py-2" : "px-4 py-4")} data-testid="remote-error">
      <AlertCircle size={16} className="shrink-0 text-rose-200" />
      <span className="flex-1">{remoteErrorText[kind]}</span>
      <button type="button" onClick={onRetry} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/12 px-3 text-xs text-mist hover:bg-white/[0.06]">
        <RotateCw size={13} /> Retry
      </button>
    </div>
  );
}

/**
 * A discovery shelf backed by one real Audius query (see lib/audius/shelves.ts). Loads when it nears
 * the viewport, paginates with "More", and says plainly where the list comes from.
 */
export function AudiusShelf({ id, title, source }: { id: string; title: string; source: string }) {
  const [visible, setVisible] = useState(false);
  const [ref, setRef] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!ref || visible) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setVisible(true), { rootMargin: "600px 0px" });
    io.observe(ref);
    return () => io.disconnect();
  }, [ref, visible]);
  const first = useRemote(visible ? `shelf:${id}` : null, () => fetchShelf(id));
  const [more, setMore] = useState<TrackPage[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const pages = first.status === "ready" ? [first.data, ...more] : [];
  const ids = [...new Set(pages.flatMap((p) => p.trackIds))];
  const last = pages[pages.length - 1];
  const context: PlayContext = { type: "explore", id, label: title, href: "/" };
  const loadMore = async () => {
    if (!last) return;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const next = await fetchShelf(id, last.offset + last.limit);
      setMore((m) => [...m, next]);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };
  const headingId = `shelf-${id}`;
  return (
    <section ref={setRef} aria-labelledby={headingId} className="mb-12" data-testid="audius-shelf" data-shelf={id} data-state={first.status}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 id={headingId} className="text-xl font-semibold tracking-[-0.02em] text-mist md:text-2xl">
            {title}
          </h3>
          <p className="mt-1 text-xs text-silver-400">
            {source} ·{" "}
            <a href="https://audius.co" target="_blank" rel="noopener noreferrer" className="tap inline-flex items-center gap-0.5 hover:text-mist hover:underline">
              Audius <ExternalLink size={10} />
            </a>
          </p>
        </div>
        {first.status === "ready" && ids.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const playable = ids.filter((x) => !getTrack(x)?.remote?.unavailable);
              if (playable.length) usePlayer.getState().playTracks(playable, 0, context);
            }}
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-white/12 px-4 text-sm text-mist hover:bg-white/[0.06]"
            aria-label={`Play all ${title}`}
          >
            <Play size={14} fill="currentColor" /> Play
          </button>
        )}
      </div>
      {(first.status === "loading" || first.status === "idle") && <ShelfSkeleton />}
      {first.status === "error" && <RemoteError kind={first.error} onRetry={first.retry} />}
      {first.status === "ready" && ids.length === 0 && <p className="glass-subtle rounded-2xl px-4 py-4 text-sm text-silver-400">Nothing here on Audius right now.</p>}
      {ids.length > 0 && (
        <ul className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-3 [scrollbar-width:thin]" aria-label={`${title} tracks`}>
          {ids.map((tid, i) => (
            <RemoteTrackCard key={tid} id={tid} ids={ids} context={context} index={i} />
          ))}
          {last?.hasMore && (
            <li className="grid w-[120px] shrink-0 place-items-center">
              <button type="button" onClick={loadMore} disabled={loadingMore} className="min-h-11 rounded-full border border-white/12 px-4 text-sm text-mist hover:bg-white/[0.06] disabled:opacity-50">
                {loadingMore ? "Loading…" : moreError ? "Retry" : "More"}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
