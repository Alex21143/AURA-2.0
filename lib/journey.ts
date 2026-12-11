import * as THREE from "three";
import { BASE_ENVIRONMENT, type Environment } from "@/lib/environments";

/**
 * AURA's world is ONE continuous map. The camera travels a single choreographed path through it,
 * parameterised by `u` (0 … KEYFRAMES.length-1, fractional). Scrolling the home page, opening a
 * collection or choosing a destination all just move `u`; the camera then glides along the same
 * path — it never teleports and the scene is never swapped.
 *
 * Geography (world units ≈ metres, −z is "ahead" from the opening street):
 *   City street      z +16 … −135, x ±18 (viaduct crosses at z −122)
 *   Canal + bridge   canal z −136 … −176; arched bridge at x 0, z −133 … −179
 *   Ocean + beach    canal opens east into the sea; beach along x ≈ 20–50, z −180 … −320
 *   Rooftop          tower on the south shore, terrace at y 28 around (−16, −196), looking back north
 *   Music garden     floating island over the sea around (70, 14, −300)
 */

export type PlaceId = "city" | "bridge" | "ocean" | "rooftop" | "garden";

export interface Place {
  id: PlaceId;
  name: string;
  blurb: string;
  /** Path parameter where the camera arrives at this place. */
  u: number;
  /** Approximate world-space centre and radius (used for culling and labels). */
  center: [number, number, number];
  radius: number;
}

export const PLACES: Place[] = [
  { id: "city", name: "Lo-fi City", blurb: "Lamplit streets and glowing windows", u: 1, center: [0, 6, -60], radius: 120 },
  { id: "bridge", name: "Moonlit Bridge", blurb: "Lanterns over the canal", u: 4, center: [0, 3, -156], radius: 70 },
  { id: "ocean", name: "Moonlit Ocean", blurb: "A quiet shore under the moon", u: 7, center: [60, 0, -230], radius: 140 },
  { id: "rooftop", name: "Rooftop Overlook", blurb: "The whole city, from above", u: 9, center: [-16, 28, -196], radius: 90 },
  { id: "garden", name: "Music Garden", blurb: "Where the notes grow", u: 11.5, center: [70, 14, -300], radius: 60 },
];
export const PLACE_MAP = new Map(PLACES.map((p) => [p.id, p]));

type V3 = [number, number, number];
/** Camera keyframes: position and what it looks at. Arrival points are the PLACES' `u`. */
export const KEYFRAMES: Array<{ pos: V3; look: V3 }> = [
  { pos: [0, 2.6, 16], look: [8, 15, -80] }, //            0  opening: the sky over the street
  { pos: [0, 1.8, 3], look: [0, 3.4, -100] }, //           1  CITY: street level
  { pos: [0.5, 1.9, -55], look: [0, 3.3, -140] }, //       2  walking the street
  { pos: [0, 2.3, -112], look: [3, 4.6, -175] }, //        3  under the viaduct, bridge ahead
  { pos: [0.3, 5.7, -150], look: [40, 3, -196] }, //       4  BRIDGE crest, over the water toward the sea
  { pos: [6, 2.6, -185], look: [60, 2, -206] }, //         5  off the bridge, shore walk
  { pos: [32, 2.2, -197], look: [130, 4.5, -290] }, //     6  onto the beach
  { pos: [45, 1.6, -207], look: [160, 7, -322] }, //       7  OCEAN: at the water's edge
  { pos: [18, 13, -214], look: [-12, 12, -120] }, //       8  rising, turning back toward the city
  { pos: [-16, 30.2, -197], look: [-6, 10, -40] }, //      9  ROOFTOP overlook
  { pos: [4, 27.5, -232], look: [62, 16, -292] }, //      10  turning to the stepping stones
  { pos: [48, 18.6, -272], look: [70, 15.5, -300] }, //  11  MUSIC GARDEN: arrival
  { pos: [62, 17.8, -291], look: [80, 15, -320] }, //     12  among the flowers
];
export const U_MAX = KEYFRAMES.length - 1;

/* ── sampling ─────────────────────────────────────────────────────────────── */

const posCurve = new THREE.CatmullRomCurve3(
  KEYFRAMES.map((k) => new THREE.Vector3(...k.pos)),
  false,
  "centripetal",
);

/** Heading (yaw) and pitch per keyframe, unwrapped so each segment turns the short way round. */
const angles = (() => {
  const out: Array<{ yaw: number; pitch: number }> = [];
  let prevYaw = 0;
  KEYFRAMES.forEach((k, i) => {
    const d = new THREE.Vector3(...k.look).sub(new THREE.Vector3(...k.pos)).normalize();
    let yaw = Math.atan2(d.x, -d.z); // 0 = looking down −z, positive = turning right (+x)
    if (i > 0) {
      while (yaw - prevYaw > Math.PI) yaw -= Math.PI * 2;
      while (yaw - prevYaw < -Math.PI) yaw += Math.PI * 2;
    }
    prevYaw = yaw;
    out.push({ yaw, pitch: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) });
  });
  return out;
})();

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export const clampU = (u: number) => THREE.MathUtils.clamp(Number.isFinite(u) ? u : 0, 0, U_MAX);

/** Camera position and view direction at path parameter u. Writes into the given vectors. */
export function samplePath(u: number, pos: THREE.Vector3, dir: THREE.Vector3) {
  const c = clampU(u);
  posCurve.getPoint(c / U_MAX, pos);
  const i = Math.min(Math.floor(c), U_MAX - 1);
  const t = c - i;
  const a = angles[Math.max(0, i - 1)];
  const b = angles[i];
  const d = angles[i + 1];
  const e = angles[Math.min(U_MAX, i + 2)];
  const yaw = catmull(a.yaw, b.yaw, d.yaw, e.yaw, t);
  const pitch = catmull(a.pitch, b.pitch, d.pitch, e.pitch, t);
  dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  return { yaw, pitch };
}

/** The place the camera is at (or nearest to) for a path parameter. */
export function placeAt(u: number): Place {
  let best = PLACES[0];
  for (const p of PLACES) if (Math.abs(p.u - u) < Math.abs(best.u - u)) best = p;
  return best;
}

/** The two places around u and how far between them (0 … 1, eased) — used to blend atmosphere. */
export function placeBlend(u: number): { a: Place; b: Place; f: number } {
  const c = clampU(u);
  if (c <= PLACES[0].u) return { a: PLACES[0], b: PLACES[0], f: 0 };
  for (let i = 0; i < PLACES.length - 1; i++) {
    const a = PLACES[i];
    const b = PLACES[i + 1];
    if (c <= b.u) {
      const x = (c - a.u) / (b.u - a.u);
      // Hold each place's look near its arrival point, change mostly in between.
      return { a, b, f: THREE.MathUtils.smootherstep(x, 0.15, 0.85) };
    }
  }
  const last = PLACES[PLACES.length - 1];
  return { a: last, b: last, f: 0 };
}

/**
 * Glide `current` toward `target` like a slow walk: a critically damped "smooth damp" (natural
 * acceleration and deceleration, no overshoot) with a speed cap so long trips still travel the
 * whole path. Scrolling settles quickly; travelling between destinations is slower and cinematic.
 */
/** Speed caps (path keyframes per second): even a fast fling scrolls the camera at a walkable pace. */
export const MAX_SCROLL_SPEED = 3.5;
export const MAX_TRAVEL_SPEED = 1.8;

export function stepTravel(current: number, velocity: number, target: number, dt: number, mode: "scroll" | "travel") {
  const smoothTime = mode === "scroll" ? 0.35 : 1.2;
  const maxSpeed = mode === "scroll" ? MAX_SCROLL_SPEED : MAX_TRAVEL_SPEED; // keyframes per second
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const maxChange = maxSpeed * smoothTime;
  const change = THREE.MathUtils.clamp(current - target, -maxChange, maxChange);
  const temp = (velocity + omega * change) * dt;
  let v = (velocity - omega * temp) * exp;
  let next = current - change + (change + temp) * exp;
  // Never overshoot, and come to rest exactly (so "settled" is detectable and rendering can slow down).
  if (target - current > 0 === next > target || (Math.abs(next - target) < 1e-3 && Math.abs(v) < 0.02)) {
    next = target;
    v = 0;
  }
  return { u: clampU(next), v };
}

/* ── atmosphere per place (layered over the playlist's weather) ───────────── */

export const PLACE_ENVIRONMENTS: Record<PlaceId, Environment> = {
  city: { ...BASE_ENVIRONMENT, id: "place-city", label: "Lo-fi City", fogNear: 30, fogFar: 190 },
  bridge: {
    ...BASE_ENVIRONMENT,
    id: "place-bridge",
    label: "Moonlit Bridge",
    skyTop: "#090a30",
    skyMid: "#22236e",
    skyHorizon: "#7c7ad8",
    fog: "#24235f",
    moonSize: 1.15,
    windowColor: "#ffcf9a",
    lampColor: "#ffd2a1",
    petals: 0.75,
    dust: 0.35,
    windStrength: 0.35,
    haze: 0.25,
    water: "#121446",
    fogNear: 45,
    fogFar: 260,
  },
  ocean: {
    ...BASE_ENVIRONMENT,
    id: "place-ocean",
    label: "Moonlit Ocean",
    skyTop: "#050a26",
    skyMid: "#142a6b",
    skyHorizon: "#6f93dc",
    fog: "#18275e",
    moonColor: "#eef1ff",
    moonSize: 1.35,
    stars: 1,
    cloudOpacity: 0.55,
    cloudTint: "#2b3c8a",
    petals: 0,
    dust: 0.25,
    windAngle: -0.4,
    windStrength: 0.45,
    haze: 0.35,
    particleColor: "#bcd3ff",
    water: "#0d1a4a",
    fogNear: 60,
    fogFar: 360,
  },
  rooftop: {
    ...BASE_ENVIRONMENT,
    id: "place-rooftop",
    label: "Rooftop Overlook",
    skyTop: "#0c0930",
    skyMid: "#2d1f72",
    skyHorizon: "#a47fe0",
    fog: "#2b2066",
    windowColor: "#ffc98f",
    windowLit: 0.55,
    petals: 0.1,
    dust: 0.3,
    windStrength: 0.4,
    haze: 0.45,
    water: "#151247",
    fogNear: 80,
    fogFar: 420,
  },
  garden: {
    ...BASE_ENVIRONMENT,
    id: "place-garden",
    label: "Music Garden",
    skyTop: "#120c3a",
    skyMid: "#3a2a86",
    skyHorizon: "#c39ef2",
    fog: "#3a2c7c",
    moonColor: "#f1e8ff",
    moonSize: 1.25,
    stars: 1,
    cloudOpacity: 0.6,
    cloudTint: "#4a3a9a",
    petals: 0.55,
    dust: 0.9,
    particleColor: "#e6d4ff",
    windStrength: 0.2,
    haze: 0.3,
    water: "#1a1652",
    fogNear: 40,
    fogFar: 240,
  },
};

/** Which place a collection belongs to (lo-fi/study → city & garden, chill → bridge, sleep → ocean, electronic → rooftop). */
export const COLLECTION_PLACES: Record<string, PlaceId> = {
  "midnight-thoughts": "city",
  "the-nostalgia-room": "rooftop",
  "heartbreak-season": "bridge",
  "soft-hours": "ocean",
  "rnb-therapy": "rooftop",
  "the-script-collection": "ocean",
  "lany-after-dark": "rooftop",
  "mariahs-classics": "bridge",
  "opm-after-hours": "city",
  "main-character-energy": "garden",
  "aura-originals": "garden",
  "start-here": "garden",
};

/**
 * Home-page scroll → path parameter. Each journey block in the page declares the stretch of path it
 * covers (`data-u-from`, `data-u-to`); the viewport centre's position inside a block picks u, and
 * gaps between blocks interpolate. Pure function of layout so it can be unit-tested.
 */
export function uFromLayout(blocks: Array<{ top: number; height: number; from: number; to: number }>, focusY: number): number {
  if (!blocks.length) return 0;
  const sorted = [...blocks].sort((a, b) => a.top - b.top);
  if (focusY <= sorted[0].top) return clampU(sorted[0].from);
  for (let i = 0; i < sorted.length; i++) {
    const b = sorted[i];
    const end = b.top + b.height;
    if (focusY <= end) return clampU(b.from + (b.to - b.from) * ((focusY - b.top) / Math.max(1, b.height)));
    const next = sorted[i + 1];
    if (next && focusY < next.top) return clampU(b.to + (next.from - b.to) * ((focusY - end) / Math.max(1, next.top - end)));
  }
  return clampU(sorted[sorted.length - 1].to);
}

/** Moon direction (fixed in the sky): ahead-right from the street, over the sea from the bridge, beach and garden. */
export const MOON_DIR = new THREE.Vector3(0.53, 0.29, -0.8).normalize();
