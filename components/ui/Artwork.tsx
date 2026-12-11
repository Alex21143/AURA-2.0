"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { artworkBackground, type Palette } from "@/lib/artwork";
import { cn } from "@/lib/format";
import { sizedImage } from "@/lib/imagery";
import type { LofiArt } from "@/lib/lofiArt";
import { AuraInsignia } from "@/components/brand/Brand";
import { AlbumPlaceholder, ArtistPlaceholder } from "@/components/ui/Placeholders";

interface ArtworkProps {
  seed: string;
  palette: Palette;
  /** Official / authorised image (Apple Music, Wikimedia Commons, override). Always wins. */
  src?: string;
  /** AURA's original lo-fi illustration, used when there is no official image. */
  lofi?: LofiArt;
  alt: string;
  /** Text printed on the artwork — only for AURA's own covers (playlists), never for real albums. */
  label?: string;
  sublabel?: string;
  /** Small "AURA" mark shown on lo-fi stand-ins for real releases, so they never pose as the real cover. */
  markLofi?: boolean;
  className?: string;
  rounded?: string;
  /** Requested pixel size, used to pick an appropriately sized image. */
  px?: number;
  position?: string;
  pending?: boolean;
  /** Designed base layer (shown until/unless a real or AURA image loads). Never an empty box. */
  placeholder?: { kind: "artist"; name?: string } | { kind: "album"; title?: string };
  /** Reports what is visible (real | aura | loading | fallback) — e.g. to show a credit only for a displayed photo. */
  onStateChange?: (state: "real" | "aura" | "loading" | "fallback") => void;
}

/**
 * Artwork with a fixed priority chain:
 *   1. official/authorised image → 2. AURA lo-fi illustration → 3. basic generated gradient.
 * Each layer fades in over the previous one; a failed layer simply reveals the next.
 * `data-art-state` reports what is visible: real | aura | loading | fallback.
 */
export const Artwork = memo(function Artwork({ seed, palette, src, lofi, alt, label, sublabel, markLofi, className, rounded = "rounded-2xl", px = 300, position, pending, placeholder, onStateChange }: ArtworkProps) {
  const [loaded, setLoaded] = useState<Record<string, true>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const realOk = !!src && !failed[src];
  const realLoaded = !!src && !!loaded[src];
  const lofiSrc = lofi ? (px <= 160 ? lofi.srcSmall : lofi.src) : undefined;
  const lofiOk = !!lofiSrc && !failed[lofiSrc];
  const lofiLoaded = !!lofiSrc && !!loaded[lofiSrc];
  const state = realLoaded ? "real" : (realOk && !lofiLoaded) || pending ? "loading" : lofiLoaded ? "aura" : "fallback";
  const showLabel = label && !realLoaded;
  useEffect(() => onStateChange?.(state), [state, onStateChange]);

  // Images can finish loading before hydration attaches onLoad; check `complete` when the node mounts.
  const markIfReady = useCallback((el: HTMLImageElement | null, key: string) => {
    if (!el || !el.complete) return;
    if (el.naturalWidth > 0) setLoaded((l) => (l[key] ? l : { ...l, [key]: true }));
    else setFailed((f) => (f[key] ? f : { ...f, [key]: true }));
  }, []);

  const img = (url: string, key: string, extra?: string, style?: React.CSSProperties) => (
    // eslint-disable-next-line @next/next/no-img-element -- static/remote art requested at the exact size needed
    <img
      key={key}
      ref={(el) => markIfReady(el, key)}
      src={url}
      alt=""
      aria-hidden
      loading="lazy"
      decoding="async"
      draggable={false}
      onLoad={() => setLoaded((l) => ({ ...l, [key]: true }))}
      onError={() => setFailed((f) => ({ ...f, [key]: true }))}
      style={style}
      className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-700", loaded[key] ? "opacity-100" : "opacity-0", extra)}
    />
  );

  return (
    <div
      // Decorative when alt is empty (the surrounding card/row already names it).
      role={alt ? "img" : undefined}
      aria-hidden={alt ? undefined : true}
      aria-label={!alt ? undefined : state === "aura" && markLofi ? `${alt} (AURA illustration — official artwork unavailable)` : alt}
      data-art-state={state}
      data-placeholder-kind={placeholder?.kind}
      data-lofi-theme={lofi?.theme}
      className={cn("relative isolate overflow-hidden bg-ink-850", rounded, className)}
      style={{ background: artworkBackground(seed, palette) }}
    >
      {placeholder?.kind === "artist" && <ArtistPlaceholder name={placeholder.name} seed={seed} />}
      {/* The title is only drawn on large artwork: tiny text is unreadable and would duplicate the row's own title. */}
      {placeholder?.kind === "album" && <AlbumPlaceholder title={px >= 300 ? placeholder.title : undefined} seed={seed} />}
      <div className="grain pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-overlay" aria-hidden />
      {lofiOk && !realLoaded && img(lofiSrc!, lofiSrc!)}
      {realOk && img(sizedImage(src!, px), src!, undefined, position ? { objectPosition: position } : undefined)}
      {/* An artist without a photo: portrait silhouette + initials over the AURA illustration. */}
      {placeholder?.kind === "artist" && !realLoaded && lofiLoaded && <ArtistPlaceholder name={placeholder.name} seed={seed} overlay />}
      {/* specular sheen + edge light: shared by every artwork surface */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(155deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 32%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.3) 100%)" }}
      />
      {showLabel && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/45 to-transparent p-[9%] pt-[20%]" aria-hidden>
          {sublabel && <p className="mb-1 text-[0.55em] font-medium uppercase tracking-[0.25em] text-white/70">{sublabel}</p>}
          <p className="text-[1em] font-semibold leading-[1.05] tracking-tight text-white text-balance-safe [text-shadow:0_2px_12px_rgba(0,0,0,0.35)]">{label}</p>
        </div>
      )}
      {/* The AURA insignia marks original AURA artwork only — never an official cover. */}
      {markLofi && state === "aura" && px > 90 && (
        <AuraInsignia className="absolute bottom-[6%] left-[6%] h-[11%] min-h-4 w-auto text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]" />
      )}
      <div aria-hidden className={cn("pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10", rounded)} />
    </div>
  );
});
