import * as THREE from "three";
import { mergeGeometries as mergeGeometriesImpl } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ThreeEvent } from "@react-three/fiber";
import { useWorld } from "@/store/world";

/** Shared uniforms updated once per frame by the world (cheap: shaders read them directly). */
export const WORLD_UNIFORMS = {
  uTime: { value: 0 },
  uLevel: { value: 0 }, // real audio level (0 without signal)
  uWindowColor: { value: new THREE.Color("#ffc98f") },
  uWindowLit: { value: 0.5 },
  uFacade: { value: new THREE.Color("#221d5a") },
  uWind: { value: new THREE.Vector2() },
  uMoonDir: { value: new THREE.Vector3(0.53, 0.29, -0.8).normalize() },
};

const UI_SELECTOR =
  "a,button,input,select,textarea,label,summary,[role=button],[role=slider],[role=dialog],[role=menu],[role=listbox],[role=tab],[contenteditable=true],[data-ui],[data-no-world],.glass,.glass-strong,.glass-subtle,.glass-player";

/**
 * World interactions are optional and must never get in the way of the app: they only fire when the
 * pointer is over open "sky" (no UI element under it) and the world isn't dimmed behind content.
 */
export function worldPointer(e: ThreeEvent<PointerEvent | MouseEvent>): boolean {
  const target = e.nativeEvent?.target as Element | null;
  if (!target || !(target instanceof Element)) return false;
  if (target.closest(UI_SELECTOR)) return false;
  return useWorld.getState().dim < 0.5;
}

export function setWorldCursor(on: boolean) {
  if (typeof document !== "undefined") document.documentElement.style.cursor = on ? "pointer" : "";
}

/** Small deterministic PRNG (stable scenes across reloads). */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural building facade for instanced districts: window grid from world position, lit cells
 * from a per-building hash, occasional windows switching on/off, roofs dark. One draw call per district.
 */
export function districtMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uTime: WORLD_UNIFORMS.uTime, uLevel: WORLD_UNIFORMS.uLevel, uWindowColor: WORLD_UNIFORMS.uWindowColor, uWindowLit: WORLD_UNIFORMS.uWindowLit, uFacade: WORLD_UNIFORMS.uFacade },
    ]),
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vWorld; varying vec3 vNormal; varying float vSeed; varying vec3 vLocal; varying vec3 vScale;
      #include <fog_pars_vertex>
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vLocal = position;
        vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vSeed = aSeed;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uLevel; uniform vec3 uWindowColor; uniform float uWindowLit; uniform vec3 uFacade;
      varying vec3 vWorld; varying vec3 vNormal; varying float vSeed; varying vec3 vLocal; varying vec3 vScale;
      #include <fog_pars_fragment>
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 n = normalize(vNormal);
        float shade = 0.55 + 0.25 * n.y + 0.2 * abs(n.x);
        vec3 col = uFacade * shade;
        if (n.y < 0.5) {
          // facade coordinates in metres along the wall
          vec2 f = vec2(abs(n.x) > 0.5 ? vLocal.z * vScale.z : vLocal.x * vScale.x, (vLocal.y + 0.5) * vScale.y);
          vec2 cell = floor(f / vec2(1.7, 2.9));
          vec2 g = fract(f / vec2(1.7, 2.9));
          float win = step(0.2, g.x) * step(g.x, 0.8) * step(0.28, g.y) * step(g.y, 0.82);
          float hsh = h21(cell + vSeed * 17.0);
          float lit = step(1.0 - uWindowLit, hsh);
          // A few windows switch on/off over minutes; the rest stay steady.
          lit *= step(0.04, fract(hsh * 23.0 + uTime * 0.003 * (0.3 + hsh)));
          vec3 warm = mix(uWindowColor, vec3(0.78, 0.72, 1.0), step(0.72, fract(hsh * 7.0)) * 0.6);
          float ground = step(2.9, f.y); // street level stays darker
          col = mix(col, warm * (0.75 + 0.35 * hsh) * (1.0 + uLevel * 0.12), win * lit * ground);
          col = mix(col, uFacade * 0.35, win * (1.0 - lit) * 0.6);
        } else {
          col = uFacade * 0.42;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
}

/** Soft radial glow texture (shared). */
let glow: THREE.CanvasTexture | null = null;
export function sharedGlow() {
  if (glow) return glow;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glow = new THREE.CanvasTexture(c);
  return glow;
}

/** Music-note glyph atlas (♪ ♫ ♩ ♬ drawn as shapes, no fonts needed): 4 cells in a 2×2 grid. */
let notes: THREE.CanvasTexture | null = null;
export function noteAtlas() {
  if (notes) return notes;
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S * 2;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.strokeStyle = "#fff";
  g.lineCap = "round";
  const head = (x: number, y: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(-0.45);
    g.beginPath();
    g.ellipse(0, 0, 15, 10.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  const stem = (x: number, y0: number, y1: number) => {
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x, y1);
    g.stroke();
  };
  // cell 0: eighth note ♪
  head(52, 94); stem(65, 90, 26); g.lineWidth = 7; g.beginPath(); g.moveTo(65, 28); g.quadraticCurveTo(96, 44, 88, 72); g.stroke();
  // cell 1: beamed pair ♫
  g.save(); g.translate(S, 0); head(36, 98); head(88, 88); stem(49, 94, 30); stem(101, 84, 22); g.lineWidth = 11; g.beginPath(); g.moveTo(49, 32); g.lineTo(101, 22); g.stroke(); g.restore();
  // cell 2: quarter note ♩
  g.save(); g.translate(0, S); head(56, 96); stem(69, 92, 24); g.restore();
  // cell 3: double beamed ♬
  g.save(); g.translate(S, S); head(36, 100); head(88, 92); stem(49, 96, 30); stem(101, 88, 24); g.lineWidth = 9; g.beginPath(); g.moveTo(49, 32); g.lineTo(101, 24); g.moveTo(49, 48); g.lineTo(101, 40); g.stroke(); g.restore();
  notes = new THREE.CanvasTexture(c);
  notes.colorSpace = THREE.SRGBColorSpace;
  return notes;
}

/** Merge geometries that may differ in attributes/indexing: keeps position + normal only. */
export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    return n;
  });
  const merged = mergeGeometriesImpl(clean, false);
  if (!merged) throw new Error("mergeParts failed");
  merged.computeBoundingSphere();
  return merged;
}
