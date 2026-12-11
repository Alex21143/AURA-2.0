"use client";

import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { ArrowDown, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Magnetic } from "@/components/ui/Magnetic";
import { AuraWordmark, TAGLINE } from "@/components/brand/Brand";
import { DEFAULT_CONTEXT, LIBRARY_ORDER, getTrack } from "@/lib/catalog";
import { useReducedMotion } from "@/lib/hooks";
import { usePlayer } from "@/store/player";
import { useUI } from "@/store/ui";
import { useWorld } from "@/store/world";

function greetingFor(hour: number) {
  if (hour < 5) return "Late night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/**
 * The home entry sequence. The lo-fi city itself lives in the persistent <World/> behind the
 * page; this section only provides scroll distance and the title overlay, and feeds its scroll
 * progress to the world camera (sky → street level → among the floating album covers).
 */
export function ImmersiveHero() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const setImmersive = useUI((s) => s.setImmersive);
  const [greeting, setGreeting] = useState("Welcome");
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const applyProgress = (v: number) => {
    const w = useWorld.getState();
    w.setHeroProgress(v);
    setImmersive(v < 0.6);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the local clock is only known on the client
    setGreeting(greetingFor(new Date().getHours()));
    applyProgress(scrollYProgress.get());
    return () => {
      setImmersive(false);
      const w = useWorld.getState();
      w.setHeroProgress(1);
      w.setOnHome(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount/unmount
  }, []);

  useMotionValueEvent(scrollYProgress, "change", applyProgress);

  const introOpacity = useTransform(scrollYProgress, [0, 0.28], [1, 0]);
  const introY = useTransform(scrollYProgress, [0, 0.28], [0, -80]);
  const midOpacity = useTransform(scrollYProgress, [0.3, 0.45, 0.62, 0.74], [0, 1, 1, 0]);
  const midY = useTransform(scrollYProgress, [0.3, 0.74], [30, -30]);
  const hintOpacity = useTransform(scrollYProgress, [0, 0.08], [1, 0]);

  // The main Play button plays what is selected: Alice — GDee on first launch, or the listener's own pick.
  const current = usePlayer((s) => (s.queue[s.index] ? getTrack(s.queue[s.index]) : undefined));
  const isPlaying = usePlayer((s) => s.playing);
  const playSelected = () => {
    const s = usePlayer.getState();
    if (s.queue.length) return s.playing ? undefined : s.togglePlay();
    if (LIBRARY_ORDER.length) s.playTracks(LIBRARY_ORDER, 0, DEFAULT_CONTEXT);
  };
  // "Enter AURA" walks you into the city: scroll to the first music of the journey.
  const enter = () => document.querySelector("[data-place-music='city']")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });

  return (
    <section ref={ref} aria-label="Welcome to AURA" data-u-from={0} data-u-to={1} data-dim={0} className={reduced ? "relative h-[100dvh]" : "relative h-[220vh] md:h-[260vh]"}>
      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        <motion.div style={reduced ? undefined : { opacity: introOpacity, y: introY }} className="pointer-events-none absolute inset-0 flex flex-col items-center justify-start px-6 pt-[16vh] text-center md:pt-[13vh]">
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.9 }} className="mb-5 text-[11px] font-medium uppercase tracking-[0.5em] text-lavender-200/90 [text-shadow:0_2px_20px_rgba(20,10,60,0.8)]" suppressHydrationWarning>
            {greeting}
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, scale: 0.96, filter: "blur(12px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
            className="w-[min(86vw,640px)] [filter:drop-shadow(0_6px_40px_rgba(40,20,110,0.7))]"
          >
            <AuraWordmark className="h-auto w-full" title="AURA" />
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.9 }} className="mt-2 pl-[0.4em] text-[11px] font-medium uppercase tracking-[0.4em] text-lavender-200/90 [text-shadow:0_2px_16px_rgba(20,10,60,0.9)] md:text-xs">
            {TAGLINE}
          </motion.p>
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.9 }} className="mt-5 max-w-md text-balance text-base leading-relaxed text-lavender-200/90 [text-shadow:0_2px_24px_rgba(20,10,60,0.9)] md:text-lg">
            A lo-fi city for late nights, slow songs and everything you feel in between.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1, duration: 0.9 }} className="pointer-events-auto mt-9 flex flex-wrap items-center justify-center gap-3">
            <Magnetic>
              <button type="button" onClick={playSelected} data-testid="hero-play" className="inline-flex h-12 items-center gap-2.5 rounded-full bg-mist px-6 text-sm font-medium text-ink-950 shadow-[0_10px_40px_-10px_rgba(228,222,254,0.7)] transition-transform hover:scale-[1.03] active:scale-[0.97]">
                <Play size={16} fill="currentColor" /> {isPlaying ? "Playing" : "Play"} {current ? <span suppressHydrationWarning>{current.title}</span> : "AURA"}
              </button>
            </Magnetic>
            <Magnetic>
              <button type="button" onClick={enter} className="glass inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-medium text-mist">
                Enter AURA
              </button>
            </Magnetic>
          </motion.div>
        </motion.div>

        {!reduced && (
          <motion.div aria-hidden style={{ opacity: midOpacity, y: midY }} className="pointer-events-none absolute inset-0 flex items-start justify-center px-6 pt-[22vh] text-center">
            <p className="max-w-3xl text-[clamp(2rem,6vw,4.75rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-mist [text-shadow:0_4px_40px_rgba(20,10,60,0.9)]">
              Every song is a place.
              <span className="block text-lavender-200/80">Walk through them with me.</span>
            </p>
          </motion.div>
        )}

        {!reduced && (
          <motion.button type="button" onClick={enter} style={{ opacity: hintOpacity }} className="absolute bottom-[calc(var(--safe-bottom)+96px)] left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.4em] text-lavender-200/70 md:bottom-10">
            Scroll
            <motion.span animate={{ y: [0, 6, 0] }} transition={{ duration: 2, repeat: Infinity }}>
              <ArrowDown size={14} />
            </motion.span>
          </motion.button>
        )}
      </div>
    </section>
  );
}
