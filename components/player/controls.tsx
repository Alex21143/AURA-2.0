"use client";

import { motion } from "framer-motion";
import { Heart, Loader2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume, Volume1, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { IconButton } from "@/components/ui/primitives";
import { Magnetic } from "@/components/ui/Magnetic";
import { cn, formatTime } from "@/lib/format";
import { usePlayer } from "@/store/player";
import { toast } from "@/store/ui";
import { getTrack } from "@/lib/catalog";

export function PlayPauseButton({ size = "md", className }: { size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.playing && (s.status === "loading" || s.status === "buffering"));
  const empty = usePlayer((s) => s.queue.length === 0);
  const toggle = usePlayer((s) => s.togglePlay);
  const dims = { sm: "h-9 w-9", md: "h-11 w-11", lg: "h-14 w-14", xl: "h-[72px] w-[72px]" }[size];
  const icon = { sm: 16, md: 19, lg: 24, xl: 30 }[size];

  return (
    <Magnetic strength={0.22}>
      <motion.button
        type="button"
        onClick={toggle}
        disabled={empty}
        aria-label={playing ? "Pause" : "Play"}
        data-testid="player-toggle"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.93 }}
        className={cn(
          "relative grid shrink-0 place-items-center rounded-full bg-mist text-ink-950 shadow-[0_10px_30px_-8px_rgba(228,222,254,0.6)] transition-[box-shadow,opacity] hover:shadow-[0_14px_44px_-8px_rgba(228,222,254,0.85)] disabled:opacity-40",
          dims,
          className,
        )}
      >
        {loading ? (
          <Loader2 size={icon} className="animate-spin" aria-hidden />
        ) : playing ? (
          <Pause size={icon} fill="currentColor" aria-hidden />
        ) : (
          <Play size={icon} fill="currentColor" className="translate-x-[1.5px]" aria-hidden />
        )}
      </motion.button>
    </Magnetic>
  );
}

export function PrevButton({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const prev = usePlayer((s) => s.previous);
  const empty = usePlayer((s) => s.queue.length === 0);
  return (
    <IconButton label="Previous" onClick={prev} disabled={empty} size={size}>
      <SkipBack size={size === "lg" ? 24 : 18} fill="currentColor" />
    </IconButton>
  );
}

export function NextButton({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const next = usePlayer((s) => s.next);
  const empty = usePlayer((s) => s.queue.length === 0);
  return (
    <IconButton label="Next" onClick={next} disabled={empty} size={size} data-testid="player-next">
      <SkipForward size={size === "lg" ? 24 : 18} fill="currentColor" />
    </IconButton>
  );
}

export function ShuffleButton({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const shuffle = usePlayer((s) => s.shuffle);
  const toggle = usePlayer((s) => s.toggleShuffle);
  return (
    <IconButton label={shuffle ? "Disable shuffle" : "Enable shuffle"} aria-pressed={shuffle} active={shuffle} onClick={toggle} size={size}>
      <Shuffle size={size === "lg" ? 20 : 17} />
    </IconButton>
  );
}

export function RepeatButton({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const repeat = usePlayer((s) => s.repeat);
  const cycle = usePlayer((s) => s.cycleRepeat);
  const label = repeat === "off" ? "Enable repeat" : repeat === "all" ? "Repeat one" : "Disable repeat";
  return (
    <IconButton label={label} aria-pressed={repeat !== "off"} active={repeat !== "off"} onClick={cycle} size={size} data-repeat={repeat}>
      {repeat === "one" ? <Repeat1 size={size === "lg" ? 20 : 17} /> : <Repeat size={size === "lg" ? 20 : 17} />}
    </IconButton>
  );
}

export function FavoriteButton({ trackId, size = "md", className }: { trackId?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const fav = usePlayer((s) => (trackId ? s.favorites.includes(trackId) : false));
  const toggle = usePlayer((s) => s.toggleFavorite);
  if (!trackId) return null;
  return (
    <IconButton
      label={fav ? "Remove from Favorites" : "Add to Favorites"}
      aria-pressed={fav}
      size={size}
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        toggle(trackId);
        toast(fav ? "Removed from Favorites" : "Added to Favorites", fav ? undefined : { action: { label: "View", href: "/favorites" } });
      }}
    >
      <motion.span key={String(fav)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}>
        <Heart size={size === "sm" ? 16 : 18} className={fav ? "fill-lavender-300 text-lavender-300" : ""} />
      </motion.span>
    </IconButton>
  );
}

export function ProgressBar({ compact = false, className }: { compact?: boolean; className?: string }) {
  const position = usePlayer((s) => s.position);
  const mediaDuration = usePlayer((s) => s.duration);
  // Until the file has loaded, show its length as measured from the file at import (data/library.json).
  const fileDuration = usePlayer((s) => {
    const id = s.queue[s.index];
    const t = id ? getTrack(id) : undefined;
    return t?.source.kind === "file" ? t.duration : 0;
  });
  const duration = mediaDuration || fileDuration;
  const seek = usePlayer((s) => s.seek);
  const empty = usePlayer((s) => s.queue.length === 0);
  const [drag, setDrag] = useState<number | null>(null);
  const value = drag ?? position;
  const pct = duration ? Math.min(100, (value / duration) * 100) : 0;

  return (
    <div className={cn("flex w-full items-center gap-3", className)}>
      {!compact && <span className="w-10 text-right font-mono text-[11px] tabular-nums text-silver-500">{formatTime(value)}</span>}
      <input
        type="range"
        className="aura-range"
        aria-label="Seek"
        aria-valuetext={`${formatTime(value)} of ${formatTime(duration)}`}
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(value, duration || 1)}
        disabled={empty || !duration}
        style={{ "--pct": `${pct}%` } as React.CSSProperties}
        onPointerDown={() => setDrag(position)}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (drag !== null) setDrag(v);
          else seek(v);
        }}
        onPointerUp={(e) => {
          seek(Number((e.target as HTMLInputElement).value));
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      />
      {!compact && <span className="w-10 font-mono text-[11px] tabular-nums text-silver-500">{formatTime(duration)}</span>}
    </div>
  );
}

export function VolumeControl({ className, size = "compact" }: { className?: string; size?: "compact" | "large" }) {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const supported = usePlayer((s) => s.volumeSupported);
  const setVolume = usePlayer((s) => s.setVolume);
  const toggleMute = usePlayer((s) => s.toggleMute);
  const v = muted ? 0 : volume;
  const pct = Math.round(v * 100);
  const Icon = v === 0 ? VolumeX : v < 0.33 ? Volume : v < 0.66 ? Volume1 : Volume2;
  const large = size === "large";
  return (
    <div className={cn("flex items-center gap-2", large && "w-full", className)} data-testid={large ? "volume-large" : "volume-compact"}>
      <IconButton label={muted ? "Unmute" : "Mute"} aria-pressed={muted} onClick={toggleMute} size={large ? "md" : "sm"}>
        <Icon size={large ? 20 : 17} />
      </IconButton>
      {supported ? (
        <>
          <input
            type="range"
            className={cn("aura-range", large ? "aura-range-lg flex-1" : "w-24")}
            aria-label="Volume"
            aria-valuetext={`${pct}%${muted ? ", muted" : ""}`}
            min={0}
            max={1}
            step={0.01}
            value={v}
            style={{ "--pct": `${v * 100}%` } as React.CSSProperties}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
          <span className={cn("shrink-0 text-right font-mono tabular-nums text-silver-400", large ? "w-11 text-xs" : "w-8 text-[10px]")} aria-hidden>
            {pct}%
          </span>
        </>
      ) : (
        // iOS Safari: page volume is fixed by the system; only mute is scriptable.
        <p className="text-xs leading-snug text-silver-400" data-testid="volume-hardware-note">
          {muted ? "Muted. " : ""}Use your device&apos;s volume buttons to change loudness.
        </p>
      )}
    </div>
  );
}
