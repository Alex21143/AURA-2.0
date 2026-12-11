"use client";

import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { artworkBackground } from "@/lib/artwork";
import { useUI } from "@/store/ui";

/** Full-screen layer that animates a card's artwork into the next page. */
export function CinematicOverlay() {
  const transition = useUI((s) => s.transition);
  const end = useUI((s) => s.endTransition);
  const pathname = usePathname();

  useEffect(() => {
    if (!transition) return;
    const target = transition.href.split("?")[0];
    const arrived = pathname === target;
    // Fade out shortly after the destination renders; never block longer than 2.5s.
    const t = setTimeout(end, arrived ? 700 : 2600);
    return () => clearTimeout(t);
  }, [transition, pathname, end]);

  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const stage = Math.min(vw, vh) * 0.56;

  return (
    <AnimatePresence>
      {transition && (
        <motion.div
          key={transition.token}
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-[70] overflow-hidden"
          // 1) the artwork lifts toward the camera and squares up in the centre, 2) it opens into the page.
          initial={{ x: transition.rect.x, y: transition.rect.y, width: transition.rect.width, height: transition.rect.height, borderRadius: 20, rotateY: -14, rotateX: 6, opacity: 1 }}
          animate={{
            x: [transition.rect.x, (vw - stage) / 2, 0],
            y: [transition.rect.y, (vh - stage) / 2, 0],
            width: [transition.rect.width, stage, vw],
            height: [transition.rect.height, stage, vh],
            borderRadius: [20, 28, 0],
            rotateY: [-14, 0, 0],
            rotateX: [6, 0, 0],
            opacity: 1,
          }}
          exit={{ opacity: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } }}
          transition={{ duration: 1.05, times: [0, 0.52, 1], ease: [0.65, 0, 0.35, 1] }}
          style={{ background: artworkBackground(transition.seed, transition.colors), transformPerspective: 1000, boxShadow: "0 60px 140px -30px rgba(0,0,0,0.9)" }}
        >
          {transition.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- decorative, already-cached artwork
            <img src={transition.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
          )}
          <motion.div
            className="absolute inset-0 backdrop-blur-3xl"
            style={{ background: "radial-gradient(120% 80% at 50% 20%, rgba(4,4,6,0) 0%, rgba(4,4,6,0.55) 60%, rgba(4,4,6,0.9) 100%)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.55 }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
