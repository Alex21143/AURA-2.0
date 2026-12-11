import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "@/components/world/textures";

export const ROAD_HALF = 4.6;
const LOT_X = 5.8; // building frontage line
const FLOOR = 2.6;

export interface CityGeometry {
  bodies: THREE.BufferGeometry;
  facades: THREE.BufferGeometry;
  trims: THREE.BufferGeometry;
  signs: THREE.BufferGeometry;
  poles: THREE.BufferGeometry;
  wires: THREE.BufferGeometry;
  bushes: THREE.BufferGeometry;
  curbs: THREE.BufferGeometry;
  dashes: THREE.BufferGeometry;
  lamps: Array<[number, number, number]>;
}

const SIGN_COLORS = ["#ff9fcf", "#9fe7ff", "#c7a6ff", "#ffd39a"];

function placed(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) {
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return placed(new THREE.BoxGeometry(w, h, d), x, y, z);
}

function withColor(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

/** A facade plane whose UVs sample a random window block of the 8×8 atlas. */
function facadePlane(width: number, height: number, r: () => number) {
  const g = new THREE.PlaneGeometry(width, height);
  const cols = Math.max(1, Math.round(width / 1.7));
  const floors = Math.max(1, Math.round(height / FLOOR));
  const offU = Math.floor(r() * 8) / 8;
  const offV = Math.floor(r() * 8) / 8;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, offU + uv.getX(i) * (cols / 8), offV + uv.getY(i) * (floors / 8));
  return g;
}

/** Catenary-ish wire as line segments, plus per-vertex slack (0 at the poles, 1 mid-span) for wind sway. */
const slackOut: number[] = [];
function sagWire(a: THREE.Vector3, b: THREE.Vector3, sag: number, segments = 10): number[] {
  const out: number[] = [];
  let prev = a.clone();
  let prevT = 0;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(Math.PI * t) * sag;
    out.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
    slackOut.push(Math.sin(Math.PI * prevT) * sag, Math.sin(Math.PI * t) * sag);
    prev = p;
    prevT = t;
  }
  return out;
}

export function buildCity(tier: "high" | "low"): CityGeometry {
  const r = rng(42);
  slackOut.length = 0;
  const perSide = tier === "high" ? 16 : 10;
  const detail = tier === "high";
  const bodies: THREE.BufferGeometry[] = [];
  const facades: THREE.BufferGeometry[] = [];
  const trims: THREE.BufferGeometry[] = [];
  const signs: THREE.BufferGeometry[] = [];

  for (const s of [-1, 1] as const) {
    let z = 8;
    for (let i = 0; i < perSide; i++) {
      const len = 5 + r() * 5;
      const depth = 6 + r() * 5;
      const floors = 2 + Math.floor(r() * (i < 3 ? 3 : 5));
      const h = floors * FLOOR + 0.6;
      const setback = r() < 0.3 ? 0.6 : 0;
      const front = LOT_X + setback;
      const cx = s * (front + depth / 2);
      const cz = z - len / 2;
      bodies.push(box(depth, h, len, cx, h / 2, cz));
      // Road-facing facade + the face looking back toward the camera.
      facades.push(placed(facadePlane(len, h - 0.6, r), s * (front - 0.02), (h - 0.6) / 2 + 0.3, cz, -s * (Math.PI / 2)));
      facades.push(placed(facadePlane(depth, h - 0.6, r), cx, (h - 0.6) / 2 + 0.3, z + 0.02));
      // Eaves: a dark overhang typical of Japanese streets.
      trims.push(box(depth + 0.9, 0.22, len + 0.5, cx - s * 0.2, h + 0.08, cz));
      if (r() < 0.45) trims.push(box(depth * 0.5, 0.9, len * 0.4, cx + s * depth * 0.1, h + 0.6, cz - len * 0.1)); // rooftop box
      if (detail) {
        for (let f = 1; f < floors; f++) {
          if (r() < 0.45) {
            const bl = len * (0.45 + r() * 0.35);
            const bz = cz + (r() - 0.5) * (len - bl) * 0.8;
            const bx = s * (front - 0.45);
            trims.push(box(0.95, 0.1, bl, bx, f * FLOOR + 0.05, bz)); // slab
            trims.push(box(0.05, 0.75, bl, s * (front - 0.92), f * FLOOR + 0.45, bz)); // railing
          }
        }
        if (r() < 0.3) trims.push(box(0.9, 0.08, len * 0.7, s * (front - 0.45), FLOOR + 0.25, cz)); // shop awning
      }
      if (r() < 0.35) {
        const sy = 2.2 + r() * Math.max(0.5, h - 4);
        signs.push(withColor(box(0.12, 1.4 + r() * 1.2, 0.55, s * (front - 0.35), sy, z - 0.6), SIGN_COLORS[Math.floor(r() * SIGN_COLORS.length)]));
      }
      z -= len + (r() < 0.25 ? 1.2 + r() * 2 : 0.15);
    }
  }

  // Telephone poles (left) with sagging wires, a few crossing the street.
  const poles: THREE.BufferGeometry[] = [];
  const wire: number[] = [];
  const poleX = -(ROAD_HALF + 0.35);
  const spacing = 13;
  const count = detail ? 9 : 6;
  const tops: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const z = 4 - i * spacing;
    poles.push(placed(new THREE.CylinderGeometry(0.08, 0.12, 9.6, 6), poleX, 4.8, z));
    poles.push(box(1.7, 0.08, 0.08, poleX + 0.2, 8.9, z));
    poles.push(box(1.3, 0.07, 0.07, poleX + 0.15, 8.25, z));
    if (i % 3 === 1) poles.push(placed(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 8), poleX - 0.35, 7.6, z)); // transformer
    tops.push(new THREE.Vector3(poleX, 8.9, z));
  }
  for (let i = 0; i < tops.length - 1; i++) {
    for (const [dx, dy] of [[-0.6, 0], [-0.15, 0], [0.35, 0], [0.9, 0], [-0.3, -0.65], [0.6, -0.65]] as const) {
      const a = tops[i].clone().add(new THREE.Vector3(dx, dy, 0));
      const b = tops[i + 1].clone().add(new THREE.Vector3(dx, dy, 0));
      wire.push(...sagWire(a, b, 0.55 + Math.abs(dx) * 0.2));
    }
    if (i % 2 === 0) {
      const a = tops[i].clone().add(new THREE.Vector3(0.9, -0.2, 0));
      const b = new THREE.Vector3(LOT_X, 6.2 + (i % 3), tops[i].z - 4);
      wire.push(...sagWire(a, b, 0.9, 14));
    }
  }
  // A few wires running toward the vanishing point for depth.
  const last = tops[tops.length - 1];
  for (const dx of [-0.6, 0.35]) wire.push(...sagWire(last.clone().add(new THREE.Vector3(dx, 0, 0)), new THREE.Vector3(poleX + dx, 7.5, last.z - 60), 1.2, 16));
  const wires = new THREE.BufferGeometry();
  wires.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
  wires.setAttribute("slack", new THREE.Float32BufferAttribute(slackOut.slice(), 1));

  // Street lamps (right side).
  const lamps: Array<[number, number, number]> = [];
  for (let z = 2; z > -110; z -= 21) {
    const x = ROAD_HALF + 0.3;
    poles.push(placed(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 6), x, 2.6, z));
    poles.push(box(0.9, 0.05, 0.05, x - 0.45, 5.15, z));
    lamps.push([x - 0.85, 5.05, z]);
  }

  const bushes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < (detail ? 14 : 7); i++) {
    const s = r() < 0.5 ? -1 : 1;
    const g = new THREE.IcosahedronGeometry(0.45 + r() * 0.5, 0);
    g.scale(1, 0.8, 1);
    bushes.push(placed(g, s * (ROAD_HALF + 0.9), 0.4, 4 - r() * 90));
  }

  const curbs = mergeGeometries([box(1.2, 0.16, 140, -(ROAD_HALF + 0.6), 0.08, -60), box(1.2, 0.16, 140, ROAD_HALF + 0.6, 0.08, -60)])!;
  const dashParts: THREE.BufferGeometry[] = [];
  for (let z = 6; z > -130; z -= 6) {
    const g = new THREE.PlaneGeometry(0.12, 2.4);
    g.rotateX(-Math.PI / 2);
    dashParts.push(placed(g, 0, 0.012, z));
  }

  const merge = (list: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)), false)!;
    g.computeBoundingSphere();
    return g;
  };

  return {
    bodies: merge(bodies),
    facades: merge(facades),
    trims: merge(trims),
    signs: merge(signs),
    poles: merge(poles),
    wires,
    bushes: merge(bushes),
    curbs,
    dashes: merge(dashParts),
    lamps,
  };
}
