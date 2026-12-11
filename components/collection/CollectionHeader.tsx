"use client";

import { motion } from "framer-motion";
import { Pause, Play, Shuffle } from "lucide-react";
import type { ReactNode } from "react";
import { Artwork } from "@/components/ui/Artwork";
import { Button } from "@/components/ui/primitives";
import { Magnetic } from "@/components/ui/Magnetic";
import type { Palette } from "@/lib/artwork";
import { cn } from "@/lib/format";
import { lofiArtFor } from "@/lib/lofiArt";
import type { PlayContext } from "@/lib/types";
import { usePlayer } from "@/store/player";

interface CollectionHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  meta: ReactNode;
  seed: string;
  palette: Palette;
  artSrc?: string;
  artLabel?: string;
  artSublabel?: string;
  round?: boolean;
  trackIds: string[];
  context: PlayContext;
  actions?: ReactNode;
  /** Custom artwork node (real album cover / artist photo); replaces the generated artwork. */
  art?: ReactNode;
  credit?: ReactNode;
}

export function CollectionHeader({ eyebrow, title, description, meta, seed, palette, artSrc, artLabel, artSublabel, round, trackIds, context, actions, art, credit }: CollectionHeaderProps) {
  const playingHere = usePlayer((s) => s.playing && s.context?.type === context.type && s.context?.id === context.id);
  const isHere = usePlayer((s) => s.context?.type === context.type && s.context?.id === context.id && s.queue.length > 0);

  const playAll = () => {
    const s = usePlayer.getState();
    if (isHere) s.togglePlay();
    else s.playTracks(trackIds, 0, context, { shuffle: false });
  };
  const shuffle = () => usePlayer.getState().playTracks(trackIds, 0, context, { shuffle: true });

  return (
    <header className="relative mb-12 md:mb-16">
      {/* Atmospheric wash from the artwork */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-[20vw] -right-[10vw] -top-40 -z-10 h-[620px] opacity-55 blur-3xl"
        style={{ background: `radial-gradient(60% 60% at 25% 40%, ${palette[1]}, transparent 70%), radial-gradient(40% 40% at 70% 30%, color-mix(in srgb, ${palette[2]} 30%, transparent), transparent 70%)` }}
      />
      <div className="flex flex-col gap-8 md:flex-row md:items-end md:gap-12">
        <motion.div
          initial={{ opacity: 0, scale: 1.08, filter: "blur(18px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className={cn("w-[68vw] max-w-[340px] shrink-0 self-center md:w-[300px] md:self-auto lg:w-[340px]", round && "rounded-full")}
        >
          {art ?? (<Artwork
            lofi={lofiArtFor({ kind: "playlist", id: seed })}
            seed={seed}
            palette={palette}
            src={artSrc}
            alt={`${title} artwork`}
            label={artLabel}
            sublabel={artSublabel}
            className="aspect-square w-full text-[1.9rem] shadow-[0_50px_100px_-30px_rgba(0,0,0,0.95)]"
            rounded={round ? "rounded-full" : "rounded-[30px]"}
            px={600}
          />)}
          {credit && <div className="mt-3 text-center md:text-left">{credit}</div>}
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0"
        >
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.32em] text-lavender-300/80">{eyebrow}</p>
          <h1 className="text-balance text-[2.6rem] font-semibold leading-[0.95] tracking-[-0.05em] md:text-6xl xl:text-[5.2rem]" data-testid="collection-title">
            {title}
          </h1>
          {description && <p className="mt-5 max-w-2xl text-base leading-relaxed text-silver-300">{description}</p>}
          <div className="mt-4 text-sm text-silver-400">{meta}</div>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Magnetic>
              <Button variant="primary" onClick={playAll} disabled={!trackIds.length} className="h-12 px-6" data-testid="play-all">
                {playingHere ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                {playingHere ? "Pause" : isHere ? "Resume" : "Play all"}
              </Button>
            </Magnetic>
            <Button variant="glass" onClick={shuffle} disabled={!trackIds.length} className="h-12 px-5" data-testid="shuffle-all">
              <Shuffle size={16} /> Shuffle
            </Button>
            {actions}
          </div>
        </motion.div>
      </div>
    </header>
  );
}
