"use client";

import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { SHORTCUTS } from "@/components/providers/KeyboardShortcuts";
import { useMediaQuery, useReducedMotion } from "@/lib/hooks";
import { cn } from "@/lib/format";
import { useSettings } from "@/store/settings";
import { useUI } from "@/store/ui";

export function Toaster() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  const hold = useUI((s) => s.holdToast);
  const release = useUI((s) => s.releaseToast);
  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-0 z-[90] flex flex-col items-center gap-2 px-4 bottom-[calc(64px+var(--safe-bottom)+84px)] md:bottom-[116px]"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            onPointerEnter={() => hold(t.id)}
            onPointerLeave={() => release(t.id)}
            onFocus={() => hold(t.id)}
            onBlur={() => release(t.id)}
            className={cn(
              "glass-strong pointer-events-auto flex max-w-md items-center gap-4 rounded-full py-2.5 pl-5 pr-2.5 text-sm",
              t.tone === "error" && "border-rose-300/20",
            )}
          >
            <span className={t.tone === "error" ? "text-rose-100" : "text-mist"}>{t.message}</span>
            {t.action &&
              (t.action.href ? (
                <Link href={t.action.href} onClick={() => dismiss(t.id)} className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium hover:bg-white/15">
                  {t.action.label}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    t.action?.onClick?.();
                    dismiss(t.id);
                  }}
                  className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium hover:bg-white/15"
                >
                  {t.action.label}
                </button>
              ))}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ShortcutsDialog() {
  const open = useUI((s) => s.shortcutsOpen);
  const setOpen = useUI((s) => s.setShortcutsOpen);
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts" width="max-w-lg">
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {SHORTCUTS.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3 py-1 text-sm">
            <span className="text-silver-300">{s.label}</span>
            <span className="flex gap-1">
              {s.keys.map((k) => (
                <kbd key={k} className="min-w-6 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-center font-mono text-[11px] text-silver-300">
                  {k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

const INTERACTIVE = "a, button, [role='button'], [role='option'], input[type='range'], label, summary, [data-cursor]";

/**
 * Custom cursor: a precise dot plus a soft ring that eases after it, grows over
 * interactive elements and snaps toward magnetic ones. Only on fine pointers, never
 * with reduced motion, and switchable in Settings. Focus outlines are untouched.
 */
export function CursorLayer() {
  const enabled = useSettings((s) => s.customCursor);
  const fine = useMediaQuery("(pointer: fine) and (hover: hover)");
  const reduced = useReducedMotion();
  const active = enabled && fine && !reduced;

  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const rx = useSpring(x, { stiffness: 380, damping: 32, mass: 0.6 });
  const ry = useSpring(y, { stiffness: 380, damping: 32, mass: 0.6 });
  const [hover, setHover] = useState(false);
  const [down, setDown] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (!active) {
      root.classList.remove("aura-cursor-on");
      return;
    }
    root.classList.add("aura-cursor-on");
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x.set(e.clientX);
      y.set(e.clientY);
      setVisible(true);
      const el = e.target as Element | null;
      setHover(!!el?.closest?.(INTERACTIVE));
    };
    const leave = () => setVisible(false);
    const pd = () => setDown(true);
    const pu = () => setDown(false);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("mouseleave", leave);
    window.addEventListener("pointerdown", pd);
    window.addEventListener("pointerup", pu);
    return () => {
      root.classList.remove("aura-cursor-on");
      window.removeEventListener("pointermove", move);
      document.removeEventListener("mouseleave", leave);
      window.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointerup", pu);
    };
  }, [active, x, y]);

  if (!active) return null;
  return (
    <div aria-hidden className={cn("pointer-events-none fixed inset-0 z-[100] transition-opacity duration-300", visible ? "opacity-100" : "opacity-0")}>
      <motion.div className="absolute left-0 top-0" style={{ x: rx, y: ry }}>
        <motion.div
          className="-translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40"
          animate={{
            width: hover ? 46 : 30,
            height: hover ? 46 : 30,
            opacity: hover ? 0.9 : 0.5,
            scale: down ? 0.85 : 1,
            backgroundColor: hover ? "rgba(228,222,254,0.08)" : "rgba(255,255,255,0)",
          }}
          transition={{ type: "spring", stiffness: 400, damping: 28 }}
        />
      </motion.div>
      <motion.div className="absolute left-0 top-0" style={{ x, y }}>
        <div className="h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-mist mix-blend-difference" />
      </motion.div>
    </div>
  );
}
