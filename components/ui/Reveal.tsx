"use client";

import { motion, useInView } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { useWorld, type Shot } from "@/store/world";

/**
 * Fades a section up into place the first time it scrolls into view. With `shot`, the
 * lo-fi world's camera moves to that framing while the section is the one being read.
 */
export function Reveal({ children, className, delay = 0, as = "section", shot, ...rest }: { children: ReactNode; className?: string; delay?: number; as?: "section" | "div"; shot?: Shot; "aria-labelledby"?: string }) {
  const Comp = as === "section" ? motion.section : motion.div;
  const ref = useRef<HTMLElement>(null);
  const centred = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => {
    if (shot && centred) useWorld.getState().setShot(shot);
  }, [shot, centred]);
  return (
    <Comp
      ref={ref as never}
      className={className}
      initial={{ opacity: 0, y: 36, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] }}
      data-shot={shot}
      {...rest}
    >
      {children}
    </Comp>
  );
}
