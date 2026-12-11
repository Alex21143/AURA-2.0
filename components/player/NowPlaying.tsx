"use client";

import { AlbumArt } from "@/components/ui/RealArt";

import { AnimatePresence, motion, useDragControls, type PanInfo } from "framer-motion";
import { ChevronDown, ExternalLink, ListMusic, ListPlus, Music2 } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Artwork } from "@/components/ui/Artwork";
import { Button, IconButton } from "@/components/ui/primitives";
import { TiltCard } from "@/components/ui/TiltCard";
import { FavoriteButton, NextButton, PlayPauseButton, PrevButton, ProgressBar, RepeatButton, ShuffleButton, VolumeControl } from "@/components/player/controls";
import { TrackBadges } from "@/components/player/PlayerBar";
import { albumPalette } from "@/lib/artwork";
import { lofiArtFor } from "@/lib/lofiArt";
import { getTrack } from "@/lib/catalog";
import { useCurrentTrack, useOfficialArtwork, useReducedMotion } from "@/lib/hooks";
import { peekResolved, subscribeResolved } from "@/lib/preview";
import { cn } from "@/lib/format";
import { artistHref } from "@/lib/links";
import { usePlayer } from "@/store/player";
import { useUI } from "@/store/ui";
import type { Track } from "@/lib/types";

function useExternalUrl(track: Track | undefined) {
  return useSyncExternalStore(
    subscribeResolved,
    () => (track ? peekResolved(track)?.externalUrl : undefined),
    () => undefined,
  );
}

function UpNext() {
  const upcoming = usePlayer((s) => s.queue.slice(s.index + 1, s.index + 4).join("|"));
  const ids = upcoming ? upcoming.split("|") : [];
  const index = usePlayer((s) => s.index);
  const jumpTo = usePlayer((s) => s.jumpTo);
  const setQueueOpen = useUI((s) => s.setQueueOpen);
  if (!ids.length) return null;
  return (
    <div className="glass-subtle rounded-3xl p-4">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-[0.24em] text-silver-500">Up next</p>
        <button type="button" onClick={() => setQueueOpen(true)} className="text-xs text-lavender-300 hover:underline">
          Open queue
        </button>
      </div>
      <ul>
        {ids.map((id, i) => {
          const t = getTrack(id);
          if (!t) return null;
          return (
            <li key={`${id}-${i}`}>
              <button type="button" onClick={() => jumpTo(index + 1 + i)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-white/[0.05]">
                <AlbumArt albumId={t.albumId} trackId={t.id} alt="" className="h-10 w-10 shrink-0" rounded="rounded-xl" px={80} />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{t.title}</span>
                  <span className="block truncate text-xs text-silver-500">{t.artist}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function NowPlayingView({ variant = "sheet", onClose }: { variant?: "sheet" | "page"; onClose?: () => void }) {
  const track = useCurrentTrack();
  const art = useOfficialArtwork(track);
  const externalUrl = useExternalUrl(track);
  const context = usePlayer((s) => s.context);
  const playing = usePlayer((s) => s.playing);
  const reduced = useReducedMotion();
  const openPicker = useUI((s) => s.openPlaylistPicker);

  if (!track) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <div className="mb-5 grid h-16 w-16 place-items-center rounded-full bg-white/[0.05] text-lavender-300">
          <Music2 />
        </div>
        <h2 className="text-xl font-semibold">Nothing is playing</h2>
        <p className="mt-2 max-w-xs text-sm text-silver-400">Pick a playlist or song and it will appear here.</p>
        <Link href="/playlists" onClick={onClose} className="mt-6">
          <Button variant="primary">Browse playlists</Button>
        </Link>
      </div>
    );
  }

  const palette = albumPalette(track.albumId);
  const onArtDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -80) usePlayer.getState().next();
    else if (info.offset.x > 80) usePlayer.getState().previous();
  };

  return (
    <div className={cn("relative mx-auto grid w-full max-w-6xl items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:gap-14", variant === "page" && "py-4")}>
      {/* Artwork */}
      <div className="relative mx-auto w-full max-w-[min(78vw,520px)]">
        <motion.div
          aria-hidden
          className="absolute -inset-10 -z-10 rounded-full opacity-70 blur-3xl"
          style={{ background: "radial-gradient(closest-side, rgb(var(--world-accent) / 0.85), transparent)" }}
          animate={reduced ? undefined : { scale: playing ? [1, 1.08, 1] : 1, opacity: playing ? [0.55, 0.8, 0.55] : 0.45 }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={track.id}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.35}
            onDragEnd={onArtDragEnd}
            initial={{ opacity: 0, scale: 0.92, rotateY: -12 }}
            animate={{ opacity: 1, scale: playing ? 1 : 0.94, rotateY: 0 }}
            exit={{ opacity: 0, scale: 0.92, rotateY: 12 }}
            transition={{ type: "spring", stiffness: 160, damping: 22 }}
            className="touch-pan-y [perspective:1200px]"
          >
            <TiltCard className="rounded-[28px]" max={5}>
            <Artwork
              seed={track.albumId}
              palette={palette}
              src={art}
              alt={`${track.album} artwork`}
              lofi={lofiArtFor({ kind: "track", id: track.id })}
              markLofi={track.artistIds[0] !== "aura-studio"}
              className="art-depth aspect-square w-full text-[clamp(1.2rem,4vw,2.4rem)]"
              rounded="rounded-[28px]"
              px={600}
             placeholder={{ kind: "album", title: track.album }} />
            </TiltCard>
            {/* soft floor reflection */}
            <div aria-hidden className="pointer-events-none mx-[6%] mt-2 h-10 rounded-[28px] opacity-40 blur-xl" style={{ background: "linear-gradient(180deg, rgb(var(--world-accent) / 0.8), transparent)" }} />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Details & controls */}
      <div className="flex flex-col gap-6">
        <div>
          {context && (
            <p className="mb-3 text-[11px] uppercase tracking-[0.24em] text-silver-500">
              Playing from{" "}
              {context.href ? (
                <Link href={context.href} onClick={onClose} className="text-silver-300 hover:text-mist">
                  {context.label}
                </Link>
              ) : (
                <span className="text-silver-300">{context.label}</span>
              )}
            </p>
          )}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={track.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-3xl font-semibold leading-tight tracking-[-0.035em] md:text-[2.6rem]" data-testid="now-playing-title">
                    {track.title}
                  </h2>
                  <p className="mt-2 text-base text-silver-300">
                    <Link href={artistHref(track.artistIds[0])} onClick={onClose} className="tap hover:text-mist hover:underline">
                      {track.artist}
                    </Link>
                    {!track.remote && (
                      <>
                        <span className="text-silver-600"> · </span>
                        <Link href={`/albums/${track.albumId}`} onClick={onClose} className="tap hover:text-mist hover:underline">
                          {track.album}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <IconButton label="Add to playlist" onClick={() => openPicker([track.id])}>
                    <ListPlus size={19} />
                  </IconButton>
                  <FavoriteButton trackId={track.id} />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <TrackBadges />
                {externalUrl && (
                  <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-silver-500 hover:text-mist">
                    {track.source.kind === "audius" ? "Streaming from Audius" : externalUrl.includes("youtube.com") ? "Playing on YouTube" : "Preview courtesy of Apple Music"} <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <ProgressBar />

        <div className="flex items-center justify-between">
          <ShuffleButton size="lg" />
          <PrevButton size="lg" />
          <PlayPauseButton size="xl" />
          <NextButton size="lg" />
          <RepeatButton size="lg" />
        </div>

        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <VolumeControl size="large" className="md:max-w-[260px]" />
          <QueueShortcut onClose={onClose} />
        </div>

        <UpNext />
      </div>
    </div>
  );
}

function QueueShortcut({ onClose }: { onClose?: () => void }) {
  const setQueueOpen = useUI((s) => s.setQueueOpen);
  return (
    <Button
      variant="glass"
      className="h-10 px-4"
      onClick={() => {
        onClose?.();
        setQueueOpen(true);
      }}
    >
      <ListMusic size={16} /> Queue
    </Button>
  );
}

/** Full-screen Now Playing overlay (mobile + desktop). Drag the handle down to dismiss. */
export function NowPlayingSheet() {
  const open = useUI((s) => s.nowPlayingOpen);
  const setOpen = useUI((s) => s.setNowPlayingOpen);
  const track = useCurrentTrack();
  const controls = useDragControls();
  const palette = track ? albumPalette(track.albumId) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
          className="fixed inset-0 z-[60] overflow-y-auto bg-ink-950/95 backdrop-blur-2xl"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", stiffness: 260, damping: 34 }}
          drag="y"
          dragListener={false}
          dragControls={controls}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 120 || info.velocity.y > 600) setOpen(false);
          }}
        >
          {palette && (
            <div
              aria-hidden
              className="pointer-events-none fixed inset-0 -z-10 opacity-60"
              style={{ background: "radial-gradient(80% 60% at 30% 20%, rgb(var(--world-accent) / 0.3), transparent 70%), radial-gradient(60% 50% at 80% 90%, rgb(var(--world-accent) / 0.12), transparent 70%)" }}
            />
          )}
          <div
            className="sticky top-0 z-10 flex touch-none items-center justify-between px-4 pb-2 pt-[max(env(safe-area-inset-top),12px)] md:px-8"
            onPointerDown={(e) => controls.start(e)}
          >
            <IconButton label="Close Now Playing" onClick={() => setOpen(false)}>
              <ChevronDown size={22} />
            </IconButton>
            <span aria-hidden className="h-1.5 w-12 rounded-full bg-white/20 md:hidden" />
            <p className="hidden text-[11px] uppercase tracking-[0.3em] text-silver-500 md:block">Now Playing</p>
            <span className="w-10" />
          </div>
          <div className="px-5 pb-[calc(var(--safe-bottom)+32px)] pt-2 md:px-10 md:pt-6">
            <NowPlayingView onClose={() => setOpen(false)} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
