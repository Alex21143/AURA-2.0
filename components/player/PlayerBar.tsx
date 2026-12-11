"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Maximize2, ListMusic } from "lucide-react";
import Link from "next/link";
import { Artwork } from "@/components/ui/Artwork";
import { IconButton } from "@/components/ui/primitives";
import { FavoriteButton, NextButton, PlayPauseButton, PrevButton, ProgressBar, RepeatButton, ShuffleButton, VolumeControl } from "@/components/player/controls";
import { albumPalette } from "@/lib/artwork";
import { lofiArtFor } from "@/lib/lofiArt";
import { useCurrentTrack, useHydrated, useOfficialArtwork } from "@/lib/hooks";
import { cn } from "@/lib/format";
import { artistHref } from "@/lib/links";
import { usePlayer, type EngineStatus } from "@/store/player";
import { useUI } from "@/store/ui";

const STATUS_BADGE: Partial<Record<EngineStatus, { text: string; tone: "info" | "warn" | "error" }>> = {
  loading: { text: "Loading", tone: "info" },
  buffering: { text: "Buffering", tone: "info" },
  blocked: { text: "Tap play to start", tone: "warn" },
  unavailable: { text: "Playback unavailable", tone: "error" },
  "network-error": { text: "Network error", tone: "error" },
  error: { text: "Can't play", tone: "error" },
};

/** Truthful playback state next to the title: Loading, Buffering, Preview, Blocked, Unavailable, Network error. */
export function TrackBadges() {
  const isPreview = usePlayer((s) => s.isPreview);
  const status = usePlayer((s) => s.status);
  const error = usePlayer((s) => s.error);
  const badge = STATUS_BADGE[status];
  if (badge)
    return (
      <span
        data-testid="playback-status"
        data-status={status}
        title={error ?? undefined}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
          badge.tone === "error" && "bg-rose-400/10 text-rose-200",
          badge.tone === "warn" && "bg-amber-300/10 text-amber-100",
          badge.tone === "info" && "border border-white/10 text-silver-400",
        )}
      >
        {badge.tone !== "info" && <AlertCircle size={11} />} {badge.text}
      </span>
    );
  if (isPreview)
    return (
      <span data-testid="playback-status" data-status={status} className="shrink-0 rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-silver-400" title="30-second preview courtesy of Apple Music">
        {status === "playing" ? "Playing preview" : "Preview"}
      </span>
    );
  return <span data-testid="playback-status" data-status={status} className="sr-only">{status}</span>;
}

export function PlayerBar() {
  const track = useCurrentTrack();
  const hydrated = useHydrated();
  const art = useOfficialArtwork(track);
  const immersive = useUI((s) => s.immersive);
  const queueOpen = useUI((s) => s.queueOpen);
  const setQueueOpen = useUI((s) => s.setQueueOpen);
  const setNowPlayingOpen = useUI((s) => s.setNowPlayingOpen);
  const hide = immersive && !track;

  return (
    <motion.section
      aria-label="Player"
      initial={false}
      animate={hide ? { y: 40, opacity: 0 } : { y: 0, opacity: 1 }}
      transition={{ duration: 0.5 }}
      className={cn(
        "glass-strong glass-rim glass-player fixed bottom-4 left-4 right-4 z-50 hidden h-[84px] items-center gap-4 rounded-[var(--radius-glass)] px-3 md:flex lg:px-4",
        hide && "pointer-events-none",
      )}
    >
      {/* Track */}
      <div className="flex min-w-0 flex-1 items-center gap-3 lg:w-[30%] lg:flex-none">
        <AnimatePresence mode="wait" initial={false}>
          {track ? (
            <motion.div
              key={track.id}
              initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(6px)" }}
              transition={{ duration: 0.35 }}
              className="flex min-w-0 items-center gap-3"
            >
              <button
                type="button"
                onClick={() => setNowPlayingOpen(true)}
                aria-label="Open Now Playing"
                className="group relative shrink-0 overflow-hidden rounded-2xl"
              >
                <Artwork seed={track.albumId} palette={albumPalette(track.albumId)} src={art} lofi={lofiArtFor({ kind: "track", id: track.id })} markLofi alt={`${track.album} artwork`} className="h-14 w-14" rounded="rounded-2xl" px={112} placeholder={{ kind: "album", title: track.album }} />
                <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <Maximize2 size={16} />
                </span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link href={track.remote ? artistHref(track.artistIds[0]) : `/albums/${track.albumId}`} className="truncate text-sm font-medium text-mist hover:underline" data-testid="player-title" data-track-id={track.id}>
                    {track.title}
                  </Link>
                  <TrackBadges />
                </div>
                <Link href={artistHref(track.artistIds[0])} className="block truncate text-xs text-silver-400 hover:text-mist hover:underline">
                  {track.artist}
                </Link>
              </div>
              <FavoriteButton trackId={track.id} size="sm" className="hidden lg:inline-flex" />
            </motion.div>
          ) : (
            <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pl-2 text-sm text-silver-500">
              {hydrated ? (
                <>
                  Nothing playing.{" "}
                  <Link href="/playlists/start-here" className="text-lavender-300 hover:underline">
                    Start Here
                  </Link>
                </>
              ) : (
                <span className="skeleton inline-block h-4 w-40 rounded-full" />
              )}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Transport */}
      <div className="flex flex-col items-center gap-0.5 lg:flex-1">
        <div className="flex items-center gap-1 lg:gap-2">
          <div className="hidden lg:block">
            <ShuffleButton size="sm" />
          </div>
          <PrevButton />
          <PlayPauseButton />
          <NextButton />
          <div className="hidden lg:block">
            <RepeatButton size="sm" />
          </div>
        </div>
        <ProgressBar className="hidden max-w-xl lg:flex" />
      </div>

      {/* Extras */}
      <div className="flex flex-1 items-center justify-end gap-1 lg:w-[30%] lg:flex-none">
        <VolumeControl className="hidden lg:flex" />
        <IconButton label={queueOpen ? "Close queue" : "Open queue"} aria-pressed={queueOpen} active={queueOpen} onClick={() => setQueueOpen(!queueOpen)} size="sm" data-testid="queue-toggle">
          <ListMusic size={17} />
        </IconButton>
        <IconButton label="Expand player" onClick={() => setNowPlayingOpen(true)} size="sm" disabled={!track}>
          <Maximize2 size={16} />
        </IconButton>
      </div>

      {/* Thin progress line for tablet widths where the full bar is hidden */}
      <ProgressLine />
    </motion.section>
  );
}

function ProgressLine() {
  const pct = usePlayer((s) => (s.duration ? (s.position / s.duration) * 100 : 0));
  return (
    <div aria-hidden className="absolute inset-x-6 bottom-1.5 h-[2px] overflow-hidden rounded-full bg-white/[0.06] lg:hidden">
      <div className="h-full bg-lavender-300/80" style={{ width: `${pct}%` }} />
    </div>
  );
}
