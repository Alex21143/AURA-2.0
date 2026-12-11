import { useId } from "react";
import brand from "@/lib/brand.json";
import { cn } from "@/lib/format";

/** AURA brand marks, rendered inline from the same geometry as /public/brand/*.svg. */

function Gradients({ id, accent = false }: { id: string; accent?: boolean }) {
  return (
    <defs>
      <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.45" stopColor="#e6dcff" />
        <stop offset="1" stopColor="#a996f2" />
      </linearGradient>
      <linearGradient id={`${id}-orbit`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#d9ccff" stopOpacity="0" />
        <stop offset="0.2" stopColor="#e9e2ff" stopOpacity={accent ? 1 : 0.95} />
        <stop offset="0.8" stopColor="#f3ecff" stopOpacity="0.95" />
        <stop offset="1" stopColor="#d9ccff" stopOpacity="0" />
      </linearGradient>
    </defs>
  );
}

/** Horizontal wordmark (main logo). */
export function AuraWordmark({ className, title = "AURA" }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const w = brand.wordmark;
  return (
    <svg viewBox={brand.wordmarkViewBox} className={className} role="img" aria-label={title} data-brand="wordmark">
      <Gradients id={id} />
      <path d={brand.orbitBack} fill="none" stroke={`url(#${id}-orbit)`} strokeWidth={2.6} strokeLinecap="round" opacity={0.85} />
      <path d={w.brandA} fill={`url(#${id}-fill)`} />
      <path d={w.U} fill={`url(#${id}-fill)`} />
      <path d={w.R} fill={`url(#${id}-fill)`} fillRule="evenodd" />
      <path d={w.A2} fill={`url(#${id}-fill)`} />
      <path d={w.brandStar} fill="#ffffff" />
      <path d={brand.orbitFront} fill="none" stroke={`url(#${id}-orbit)`} strokeWidth={3} strokeLinecap="round" />
      <path d={brand.sideSparkle} fill="#f3ecff" />
    </svg>
  );
}

/** The A mark with orbit (app icon foreground, navigation). */
export function AuraMark({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const m = brand.mark;
  return (
    <svg viewBox="0 0 120 120" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} data-brand="mark">
      <Gradients id={id} accent />
      <path d={m.orbitBack} fill="none" stroke={`url(#${id}-orbit)`} strokeWidth={3} strokeLinecap="round" opacity={0.8} />
      <g transform={m.transform}>
        <path d={m.a} fill={`url(#${id}-fill)`} />
        <path d={m.star} fill="#fbf8ff" />
      </g>
      <path d={m.orbitFront} fill="none" stroke={`url(#${id}-orbit)`} strokeWidth={3.4} strokeLinecap="round" />
      {m.sparkles.map((d) => (
        <path key={d} d={d} fill="#f6f0ff" />
      ))}
    </svg>
  );
}

/** Monochrome insignia (ring + mark). Uses currentColor. Only for AURA's own artwork. */
export function AuraInsignia({ className, title }: { className?: string; title?: string }) {
  const m = brand.mark;
  return (
    <svg viewBox="0 0 120 120" className={cn("text-current", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} data-brand="insignia">
      <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" strokeWidth={5} />
      <g transform="translate(60 60) scale(0.78) translate(-60 -60)">
        <path d={m.orbitBack} fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round" opacity={0.75} />
        <g transform={m.transform}>
          <path d={m.a} fill="currentColor" />
          <path d={m.star} fill="currentColor" />
        </g>
        <path d={m.orbitFront} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" />
      </g>
    </svg>
  );
}

export const TAGLINE = brand.tagline;
