import { useId } from "react";
import { cn } from "@/lib/format";

/**
 * AURA's designed placeholders — used when no legitimate image exists (or one fails to load).
 * Drawn in SVG (crisp at any size, no request), in AURA's midnight/violet palette, and visually
 * distinct: artists get a moonlit portrait silhouette with initials; releases get a vinyl record
 * under a crescent moon. They are the base layer of every image, so a container is never empty.
 */

const initialsOf = (name?: string) =>
  (name ?? "")
    .replace(/[^\p{L}\p{N}\s&]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "♪";

/** Deterministic star field from a seed string. */
function stars(seed: string, n: number) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const x = ((h >>> 0) % 1000) / 10;
    h = Math.imul(h ^ (h >>> 11), 2246822519);
    const y = ((h >>> 0) % 600) / 10;
    out.push([x, y, 0.25 + (((h >>> 3) % 7) / 7) * 0.55]);
  }
  return out;
}

/**
 * `overlay`: only the portrait (halo, silhouette, initials) over a soft scrim — drawn on top of an
 * AURA illustration so an artist without a photo still reads as an *artist*, not an album.
 */
export function ArtistPlaceholder({ name, seed, className, overlay }: { name?: string; seed: string; className?: string; overlay?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={cn("absolute inset-0 h-full w-full", className)} aria-hidden data-placeholder={overlay ? "artist-overlay" : "artist"}>
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="30%" r="80%">
          <stop offset="0" stopColor="#3b2f8f" />
          <stop offset="0.55" stopColor="#1a1552" />
          <stop offset="1" stopColor="#0a0a26" />
        </radialGradient>
        <radialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#efe6ff" stopOpacity="0.55" />
          <stop offset="0.6" stopColor="#b9a5ff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#b9a5ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-fig`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2370" />
          <stop offset="1" stopColor="#120f3a" />
        </linearGradient>
      </defs>
      {overlay ? (
        <rect width="100" height="100" fill="#0b0a26" opacity="0.42" />
      ) : (
        <>
          <rect width="100" height="100" fill={`url(#${id}-bg)`} />
          {stars(seed, 18).map(([x, y, o], i) => (
            <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 0.55 : 0.35} fill="#f3eeff" opacity={o} />
          ))}
        </>
      )}
      <circle cx="50" cy="40" r="30" fill={`url(#${id}-halo)`} />
      {/* head-and-shoulders silhouette against the moon halo */}
      <circle cx="50" cy="42" r="13" fill={`url(#${id}-fig)`} />
      <path d="M20,100 C22,74 35,62 50,62 C65,62 78,74 80,100 Z" fill={`url(#${id}-fig)`} />
      <path d="M37,40 A13,13 0 0 1 61,35" fill="none" stroke="#d9ccff" strokeOpacity="0.45" strokeWidth="0.8" />
      <text x="50" y="88" textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing="1.5" fill="#efe9ff" fillOpacity="0.92" style={{ fontFamily: "var(--font-geist-sans), system-ui" }}>
        {initialsOf(name)}
      </text>
    </svg>
  );
}

export function AlbumPlaceholder({ title, seed, className }: { title?: string; seed: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={cn("absolute inset-0 h-full w-full", className)} aria-hidden data-placeholder="album">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2c2378" />
          <stop offset="0.6" stopColor="#141142" />
          <stop offset="1" stopColor="#0b0a26" />
        </linearGradient>
        <radialGradient id={`${id}-disc`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#1b1748" />
          <stop offset="1" stopColor="#07061a" />
        </radialGradient>
        <linearGradient id={`${id}-label`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e6dcff" />
          <stop offset="1" stopColor="#a996f2" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}-bg)`} />
      {stars(seed, 14).map(([x, y, o], i) => (
        <circle key={i} cx={x} cy={y * 0.6} r="0.4" fill="#f3eeff" opacity={o} />
      ))}
      {/* crescent moon */}
      <circle cx="80" cy="18" r="7" fill="#f7f1ff" opacity="0.9" />
      <circle cx="83" cy="16" r="6.4" fill="#1f1a5c" />
      {/* vinyl record with grooves and a lavender label */}
      <circle cx="46" cy="60" r="30" fill={`url(#${id}-disc)`} />
      {[26, 22, 18, 14].map((r) => (
        <circle key={r} cx="46" cy="60" r={r} fill="none" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="0.6" />
      ))}
      <path d="M26,46 A24,24 0 0 1 46,36" fill="none" stroke="#c9b8ff" strokeOpacity="0.35" strokeWidth="1" />
      <circle cx="46" cy="60" r="9" fill={`url(#${id}-label)`} />
      <circle cx="46" cy="60" r="1.3" fill="#0b0a26" />
      {title && (
        <text x="6" y="94" fontSize="5.2" fontWeight="600" fill="#efe9ff" fillOpacity="0.85" style={{ fontFamily: "var(--font-geist-sans), system-ui" }}>
          {title.length > 30 ? `${title.slice(0, 29)}…` : title}
        </text>
      )}
    </svg>
  );
}
