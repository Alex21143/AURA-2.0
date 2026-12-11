"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { ChevronUp } from "lucide-react";
import { Artwork } from "@/components/ui/Artwork";
import { IconButton } from "@/components/ui/primitives";
import { PlayPauseButton } from "@/components/player/controls";
import { TrackBadges } from "@/components/player/PlayerBar";
import { albumPalette } from "@/lib/artwork";
import { lofiArtFor } from "@/lib/lofiArt";
import { useCurrentTrack, useOfficialArtwork } from "@/lib/hooks";
import { usePlayer } from "@/store/player";
import { useUI } from "@/store/ui";

/** Compact player for phones, docked above the bottom navigation. Swipe up to expand, sideways to skip. */
export function MiniPlayer() {
  const track = useCurrentTrack();
  const art = useOfficialArtwork(track);
  const open = useUI((s) => s.setNowPlayingOpen);
  const pct = usePlayer((s) => (s.duration ? (s.position / s.duration) * 100 : 0));

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y < -40) open(true);
    else if (info.offset.x < -70) usePlayer.getState().next();
    else if (info.offset.x > 70) usePlayer.getState().previous();
  };

  return (
    <AnimatePresence>
      {track && (
        <motion.section
          aria-label="Mini player"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          className="fixed inset-x-2 z-50 md:hidden"
          style={{ bottom: "calc(64px + var(--safe-bottom) + 8px)" }}
        >
          <motion.div
            drag
            dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
            dragElastic={0.25}
            onDragEnd={onDragEnd}
            className="glass-strong glass-rim glass-player relative flex h-16 touch-pan-y items-center gap-3 overflow-hidden rounded-[22px] pl-2 pr-1.5"
          >
            {/* The accessible name is the visible text with a prefix, so speech users can say what they see. */}
            <button type="button" onClick={() => open(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <span className="sr-only">Open Now Playing: </span>
              <Artwork seed={track.albumId} palette={albumPalette(track.albumId)} src={art} lofi={lofiArtFor({ kind: "track", id: track.id })} markLofi alt="" className="h-12 w-12 shrink-0" rounded="rounded-[14px]" px={96} placeholder={{ kind: "album", title: track.album }} />
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={track.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium" data-testid="mini-title" data-track-id={track.id}>
                      {track.title}
                    </span>
                    <TrackBadges />
                  </span>
                  <span className="block truncate text-xs text-silver-400">{track.artist}</span>
                </motion.span>
              </AnimatePresence>
            </button>
            <PlayPauseButton size="sm" />
            <IconButton label="Expand player" onClick={() => open(true)} size="md">
              <ChevronUp size={20} />
            </IconButton>
            <div aria-hidden className="absolute inset-x-3 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full bg-lavender-300" style={{ width: `${pct}%` }} />
            </div>
          </motion.div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
