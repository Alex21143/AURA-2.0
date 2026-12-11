"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { rng } from "@/components/world/textures";
import { albumPalette } from "@/lib/artwork";
import { getTrack } from "@/lib/catalog";
import { getAlbumArtwork } from "@/lib/imagery";
import { THEME_ACCENTS, lofiArtFor } from "@/lib/lofiArt";
import { ENVIRONMENTS } from "@/lib/environments";
import { useDeviceTier, useHydrated, useMediaQuery, useReducedMotion } from "@/lib/hooks";
import { usePlayer } from "@/store/player";
import { useWorld } from "@/store/world";
import { scrollToPlace } from "@/lib/journeyScroll";
import { COLLECTION_PLACES, PLACE_ENVIRONMENTS, placeAt, type PlaceId } from "@/lib/journey";

const LofiWorld = dynamic(() => import("@/components/world/LofiWorld"), { ssr: false, loading: () => null });

/** Maps routes + playback to world parameters: environment preset, camera shot and dimming. */
function WorldDirector() {
  const pathname = usePathname();
  const contextId = usePlayer((s) => (s.context?.type === "playlist" ? s.context.id : undefined));
  const currentId = usePlayer((s) => s.queue[s.index]);
  const { setEnv, setDim, setOnHome, setAccent, swell } = useWorld.getState();

  useEffect(() => {
    const seg = pathname.split("/").filter(Boolean);
    const viewedPlaylist = seg[0] === "playlists" && seg[1] && ENVIRONMENTS[seg[1]] ? seg[1] : undefined;
    setEnv(viewedPlaylist ?? (contextId && ENVIRONMENTS[contextId] ? contextId : "default"));
    setOnHome(pathname === "/");
    if (pathname === "/") return; // the home page drives the journey + dim from its own scroll position
    // Collections and sections live somewhere in the world; opening one travels there (never a cut).
    // Pages without a natural place (settings, legal…) leave the camera where it is.
    const place = placeForRoute(seg);
    useWorld.setState({ userPlace: null });
    if (place) useWorld.getState().travelTo(place);
    // Playlist pages let more of their atmosphere through; dense pages dim more for legibility.
    setDim(seg[0] === "now-playing" || (seg[0] === "playlists" && seg[1]) ? 0.5 : 0.62);
  }, [pathname, contextId, setEnv, setDim, setOnHome]);

  useEffect(() => {
    const t = currentId ? getTrack(currentId) : undefined;
    if (!t) return;
    // Official art reports its real dominant colour once loaded (see LofiWorld covers);
    // until then — or when AURA's lo-fi art stands in — use the illustration's light.
    const official = getAlbumArtwork(t.albumId);
    setAccent(official?.albumArtworkUrl ? hslToHex(albumPalette(t.albumId)[1]) : THEME_ACCENTS[lofiArtFor({ kind: "track", id: t.id }).theme]);
    swell();
  }, [currentId, setAccent, swell]);

  return null;
}

function placeForRoute(seg: string[]): PlaceId | null {
  const [a, b] = seg;
  if (a === "playlists" && b) return COLLECTION_PLACES[b] ?? "city";
  const map: Record<string, PlaceId> = {
    search: "city",
    explore: "garden",
    albums: "rooftop",
    artists: "rooftop",
    audius: b === "playlist" ? "bridge" : "rooftop",
    playlists: "garden",
    library: "garden",
    favorites: "garden",
    recent: "garden",
    queue: "garden",
  };
  return map[a] ?? null;
}

function hslToHex(hsl: string): string {
  const m = hsl.match(/hsl\((\d+(?:\.\d+)?)\s+(\d+)%\s+(\d+)%\)/);
  if (!m) return hsl.startsWith("#") ? hsl : "#8b7cf0";
  const h = Number(m[1]) / 360;
  const s = Number(m[2]) / 100;
  const l = Math.max(0.45, Number(m[3]) / 100);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** One illustrated view per place (simple shapes, cheap to render, no motion). */
function PlaceArt({ place, r }: { place: PlaceId; r: () => number }) {
  const e = PLACE_ENVIRONMENTS[place];
  if (place === "city") {
    return (
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <polygon points="700,620 900,620 1500,900 100,900" fill={e.road} />
        <polygon points="0,120 520,470 700,620 0,900" fill={e.facade} />
        <polygon points="1600,160 1080,480 900,620 1600,900" fill={e.facade} />
        {Array.from({ length: 22 }, (_, i) => {
          const side = i % 2 ? 1 : -1;
          const k = Math.floor(i / 2) / 11;
          const x = side < 0 ? 40 + k * 560 : 1560 - k * 560;
          const s = 1 - k * 0.8;
          return <rect key={i} x={x - (side < 0 ? 0 : 46 * s)} y={260 + k * 300} width={46 * s} height={30 * s} fill={e.windowColor} opacity={0.75} rx={2} />;
        })}
        <path d="M0,140 Q420,200 760,300 M0,170 Q420,230 760,320" stroke="#0d0b24" strokeWidth="2.5" fill="none" />
        <rect x="0" y="560" width="1600" height="26" fill="#1a1640" opacity="0.9" />
      </svg>
    );
  }
  if (place === "bridge") {
    return (
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <rect x="0" y="600" width="1600" height="300" fill={e.water} />
        <rect x="1080" y="600" width="18" height="300" fill={e.moonColor} opacity="0.25" />
        <path d="M200,640 Q800,380 1400,640" stroke="#8a4a62" strokeWidth="26" fill="none" />
        <path d="M200,600 Q800,340 1400,600" stroke="#8a4a62" strokeWidth="8" fill="none" />
        {Array.from({ length: 9 }, (_, i) => {
          const x = 260 + i * 135;
          const y = 600 - Math.sin(((x - 200) / 1200) * Math.PI) * 250;
          return <circle key={i} cx={x} cy={y - 26} r="9" fill="#ffc98a" opacity="0.9" />;
        })}
        <path d={`M0,600 ${Array.from({ length: 30 }, (_, i) => `L${i * 56},${560 - r() * 90} L${i * 56 + 40},${560 - r() * 90}`).join(" ")} L1600,600 Z`} fill={e.facade} opacity="0.85" />
      </svg>
    );
  }
  if (place === "ocean") {
    return (
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <rect x="0" y="560" width="1600" height="340" fill={e.water} />
        <polygon points="1060,560 1120,560 1300,900 900,900" fill={e.moonColor} opacity="0.18" />
        <path d="M0,760 Q400,700 760,820 T1600,780 V900 H0 Z" fill="#6d6390" opacity="0.7" />
        <rect x="560" y="575" width="40" height="8" fill="#1a1840" />
        <circle cx="575" cy="570" r="4" fill="#ffc98a" />
      </svg>
    );
  }
  if (place === "rooftop") {
    return (
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
        {Array.from({ length: 70 }, (_, i) => {
          const w = 20 + r() * 50;
          const h = 60 + r() * 260;
          return <rect key={i} x={i * 24} y={700 - h} width={w} height={h} fill={e.facade} opacity={0.75 + r() * 0.25} />;
        })}
        {Array.from({ length: 260 }, (_, i) => (
          <rect key={`w${i}`} x={r() * 1600} y={430 + r() * 260} width="3" height="4" fill={e.windowColor} opacity="0.7" />
        ))}
        <rect x="0" y="700" width="1600" height="200" fill="#211c4e" />
        <rect x="0" y="690" width="1600" height="16" fill="#2f2a63" />
      </svg>
    );
  }
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <ellipse cx="800" cy="680" rx="520" ry="70" fill="#2e2a6e" />
      <path d="M300,680 Q800,980 1300,680 Z" fill="#1d1946" />
      {Array.from({ length: 90 }, (_, i) => (
        <circle key={i} cx={330 + r() * 940} cy={640 + r() * 70} r={2 + r() * 4} fill={["#c7b2ff", "#a9c8ff", "#ffc2e0"][i % 3]} opacity="0.9" />
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <text key={`n${i}`} x={340 + r() * 920} y={360 + r() * 240} fontSize={18 + r() * 14} fill="#e8dcff" opacity="0.6">
          {i % 2 ? "♪" : "♫"}
        </text>
      ))}
    </svg>
  );
}

/** Lightweight illustrated world for no-WebGL, 3D-off and reduced-motion users: the current place, still. */
function LofiFallback() {
  const target = useWorld((s) => s.journeyTarget);
  const place = placeAt(target).id;
  const accent = useWorld((s) => s.accent);
  useEffect(() => {
    const m = accent.match(/^#([0-9a-f]{6})$/i);
    if (!m) return;
    const n = parseInt(m[1], 16);
    document.documentElement.style.setProperty("--world-accent", `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`);
  }, [accent]);
  const scenes = useMemo(() => (["city", "bridge", "ocean", "rooftop", "garden"] as PlaceId[]).map((p) => ({ p, r: rng(p.length * 31 + 7) })), []);
  return (
    <div className="absolute inset-0 overflow-hidden" data-fallback-place={place}>
      {scenes.map(({ p, r }) => {
        const e = PLACE_ENVIRONMENTS[p];
        return (
          <div key={p} className="absolute inset-0 transition-opacity duration-[1400ms]" style={{ opacity: p === place ? 1 : 0, background: `linear-gradient(180deg, ${e.skyTop} 0%, ${e.skyMid} 55%, ${e.skyHorizon} 100%)` }}>
            <div className="absolute right-[18%] top-[12%] h-[16vmin] w-[16vmin] rounded-full" style={{ background: `radial-gradient(circle at 40% 38%, #fff, ${e.moonColor} 60%, transparent 72%)`, boxShadow: `0 0 120px 40px color-mix(in srgb, ${e.moonColor} 25%, transparent)` }} />
            <PlaceArt place={p} r={r} />
          </div>
        );
      })}
    </div>
  );
}

/** Destination label revealed by clicking a distant landmark in the world. */
export function WorldLabel() {
  const label = useWorld((s) => s.label);
  const onHome = useWorld((s) => s.onHome);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!label) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the dismiss clock when a label appears
    setNow(Date.now());
    const id = window.setTimeout(() => useWorld.setState({ label: null }), 4200);
    return () => window.clearTimeout(id);
  }, [label]);
  if (!label || !now) return null;
  const go = () => {
    if (!label.place) return;
    if (!(onHome && scrollToPlace(label.place))) useWorld.getState().travelTo(label.place, true);
    useWorld.setState({ label: null });
  };
  return (
    <div
      role="status"
      data-testid="world-label"
      className="glass-strong pointer-events-auto fixed z-[60] max-w-[240px] -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-2xl px-4 py-3 text-left shadow-xl"
      style={{ left: Math.min(Math.max(label.x, 130), (typeof window !== "undefined" ? window.innerWidth : 1200) - 130), top: Math.max(label.y, 90) }}
    >
      <p className="text-sm font-semibold text-mist">{label.text}</p>
      {label.sub && <p className="mt-0.5 text-xs text-silver-300">{label.sub}</p>}
      {label.place && (
        <button type="button" onClick={go} className="mt-2 inline-flex min-h-8 items-center rounded-full border border-white/15 px-3 text-xs text-mist hover:bg-white/[0.08]">
          Go there
        </button>
      )}
    </div>
  );
}

/**
 * The persistent lo-fi city behind every page. Mounted once in the app shell so playlist
 * environment changes blend smoothly across navigation. A scrim dims it under page content.
 */
export function World() {
  const hydrated = useHydrated();
  const tier = useDeviceTier();
  const reduced = useReducedMotion();
  const fine = useMediaQuery("(pointer: fine)");
  const dim = useWorld((s) => s.dim);
  const envId = useWorld((s) => s.envId);
  const accent = useWorld((s) => s.accent);
  const rigPlace = useWorld((s) => s.place);
  const targetPlace = useWorld((s) => placeAt(s.journeyTarget).id);
  useEffect(() => {
    const m = accent.match(/^#([0-9a-f]{6})$/i);
    if (!m) return;
    const n = parseInt(m[1], 16);
    document.documentElement.style.setProperty("--world-accent", `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`);
  }, [accent]);
  const use3D = hydrated && tier !== "none" && !reduced;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-void" data-world={use3D ? "3d" : "fallback"} data-env={envId} data-place={use3D ? rigPlace : targetPlace}>
      <WorldDirector />
      {use3D ? <LofiWorld tier={tier === "high" ? "high" : "low"} finePointer={fine} /> : hydrated ? <LofiFallback /> : null}
      <div className="absolute inset-0 bg-void transition-opacity duration-[1200ms]" style={{ opacity: dim * 0.82 }} />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_45%,rgba(4,4,6,0.7)_100%)]" />
      <div className="grain absolute inset-0 opacity-[0.03]" />
    </div>
  );
}
