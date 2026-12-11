"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { COLOR_KEYS, EnvCtx, NUM_KEYS, createLive, stepAtmosphere, useEnv, type LiveEnv } from "@/components/world/env";
import { Flutter, Haze, ShootingStars } from "@/components/world/effects";
import * as THREE from "three";
import { buildCity, ROAD_HALF } from "@/components/world/cityGeometry";
import { cloudTexture, dominantColor, facadeTextures, fallbackCoverTexture, glowTexture, moonTexture, rng } from "@/components/world/textures";
import { ENVIRONMENTS } from "@/lib/environments";
import { MOON_DIR, PLACE_ENVIRONMENTS, placeAt, placeBlend, samplePath, stepTravel } from "@/lib/journey";
import { attachAnalysis, audioLevel, sampleAnalysis } from "@/lib/audioAnalysis";
import { useSettings } from "@/store/settings";
import { WORLD_UNIFORMS } from "@/components/world/places/shared";
import { Terrain } from "@/components/world/places/Terrain";
import { Districts } from "@/components/world/places/Districts";
import { Bridge, Lanterns } from "@/components/world/places/Bridge";
import { Bicycle, Boats, RooftopCat, TrafficLight, Viaduct } from "@/components/world/places/Story";
import { Rooftop } from "@/components/world/places/Rooftop";
import { CherryTrees } from "@/components/world/places/Trees";
import { Garden } from "@/components/world/places/Garden";
import { FloatingNotes } from "@/components/world/places/Notes";
import { Landmarks } from "@/components/world/places/Landmarks";
import { useAlbumArtwork, sizedImage } from "@/lib/imagery";
import { albumPalette } from "@/lib/artwork";
import { lofiArtFor } from "@/lib/lofiArt";
import { getTrack } from "@/lib/catalog";
import { usePlayer } from "@/store/player";
import { useUI } from "@/store/ui";
import { useWorld } from "@/store/world";

export type Tier = "high" | "low";

/* ───────────────────────── live environment (lerped every frame) ───────────────────────── */

const tmp = new THREE.Color();

/** Blends the live environment toward the target preset, accent and music state. */
/** Weather keys a collection's own preset contributes on top of the place's atmosphere. */
const WEATHER_KEYS = ["rain", "wet", "lightning", "windStrength", "windAngle", "leaves", "shootingStars", "sunset"] as const;
const tmpB = new THREE.Color();

/**
 * Atmosphere = the place the camera is passing through (blended between neighbouring places along
 * the path) + the current collection's weather and a hint of its colour. Everything lerps, so
 * moving through the world and switching collections are both gradual.
 */
function EnvironmentController({ live, journey }: { live: LiveEnv; journey: { u: number } }) {
  const lastSwell = useRef(useWorld.getState().swellToken);
  const lastFocus = useRef(useWorld.getState().focusToken);
  const { scene } = useThree();
  useFrame((_, dt) => {
    const w = useWorld.getState();
    const { a, b, f } = placeBlend(journey.u);
    const A = PLACE_ENVIRONMENTS[a.id];
    const B = PLACE_ENVIRONMENTS[b.id];
    const coll = w.envId !== "default" ? ENVIRONMENTS[w.envId] : undefined;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 1.3);
    for (const key of COLOR_KEYS) {
      tmp.set(A[key]).lerp(tmpB.set(B[key]), f);
      if (coll) tmp.lerp(tmpB.set(coll[key]), key === "windowColor" || key === "lampColor" ? 0.15 : 0.3);
      live[key].lerp(tmp, k);
    }
    for (const key of NUM_KEYS) {
      let v = A[key] + (B[key] - A[key]) * f;
      if (coll && (WEATHER_KEYS as readonly string[]).includes(key)) v = v * 0.35 + coll[key] * 0.65;
      live[key] += (v - live[key]) * k;
    }
    // Real audio level (0 with no real signal — never simulated).
    sampleAnalysis(usePlayer.getState().playing, Math.min(dt, 0.1));
    live.level += (audioLevel() - live.level) * Math.min(1, dt * 5);
    live.accent.lerp(tmp.set(w.accent), k);
    // Windows pick up a touch of the current artwork's colour.
    live.windowColor.lerp(live.accent, 0.012);
    const playing = usePlayer.getState().playing;
    live.activity += ((playing ? 1 : 0.35) - live.activity) * (1 - Math.exp(-dt * 0.8));
    if (w.swellToken !== lastSwell.current) {
      lastSwell.current = w.swellToken;
      live.swell = 1;
    }
    if (w.focusToken !== lastFocus.current) {
      lastFocus.current = w.focusToken;
      live.focus = 1;
    }
    stepAtmosphere(live, Math.min(dt, 0.1));
    live.swell = Math.max(0, live.swell - dt * 0.6);
    live.focus = Math.max(0, live.focus - dt * 0.9);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(live.fog).lerp(live.cloudRim, live.flash * 0.25);
      scene.fog.near = live.fogNear;
      scene.fog.far = live.fogFar * (1 - live.haze * 0.3);
    }
    WORLD_UNIFORMS.uTime.value = live.time;
    WORLD_UNIFORMS.uLevel.value = live.level;
    WORLD_UNIFORMS.uWindowColor.value.copy(live.windowColor);
    WORLD_UNIFORMS.uWindowLit.value = live.windowLit;
    WORLD_UNIFORMS.uFacade.value.copy(live.facade);
    WORLD_UNIFORMS.uWind.value.copy(live.wind);
    // Frame counter for diagnostics/tests (proves rendering pauses in background tabs).
    (window as Window & { __auraWorldFrames?: number }).__auraWorldFrames = ((window as Window & { __auraWorldFrames?: number }).__auraWorldFrames ?? 0) + 1;
  }, -1);
  return null;
}

/* ───────────────────────── background: sky, moon, clouds, skyline ───────────────────────── */

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const skyFragment = /* glsl */ `
uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform float stars; uniform float time; uniform float sunset; uniform float flash; uniform vec3 flashColor; uniform vec3 moonDir; uniform vec3 moonColor;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
  col = mix(col, top, smoothstep(0.2, 0.75, h));
  col += horizon * sunset * 0.35 * smoothstep(0.25, 0.0, abs(h - 0.02));
  vec3 cell = floor(vDir * 420.0);
  float s = step(0.9975, hash(cell)) * smoothstep(0.12, 0.45, h);
  float tw = 0.6 + 0.4 * sin(time * 1.7 + hash(cell + 3.0) * 40.0);
  col += vec3(0.9, 0.92, 1.0) * s * stars * tw;
  col += flashColor * flash * 0.35 * smoothstep(-0.05, 0.4, h);
  col += moonColor * pow(max(dot(normalize(vDir), moonDir), 0.0), 18.0) * 0.18; // moonlit haze around the moon
  gl_FragColor = vec4(col, 1.0);
}`;

function Sky() {
  const live = useEnv();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, stars: { value: 1 }, time: { value: 0 }, sunset: { value: 0 }, flash: { value: 0 }, flashColor: { value: new THREE.Color() }, moonDir: { value: MOON_DIR.clone() }, moonColor: { value: new THREE.Color() } },
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const dome = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    dome.current?.position.copy(state.camera.position); // the sky travels with you
    mat.uniforms.top.value.copy(live.skyTop);
    mat.uniforms.mid.value.copy(live.skyMid);
    mat.uniforms.horizon.value.copy(live.skyHorizon).lerp(live.accent, 0.08);
    mat.uniforms.stars.value = live.stars;
    mat.uniforms.sunset.value = live.sunset;
    mat.uniforms.time.value = state.clock.elapsedTime;
    mat.uniforms.flash.value = live.flash;
    mat.uniforms.flashColor.value.copy(live.cloudRim);
    mat.uniforms.moonColor.value.copy(live.moonColor);
  });
  return (
    <mesh ref={dome} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[420, 32, 16]} />
    </mesh>
  );
}

function Moon() {
  const live = useEnv();
  const moon = useMemo(() => moonTexture(), []);
  const glow = useMemo(() => glowTexture(), []);
  const disc = useRef<THREE.Sprite>(null);
  const halo = useRef<THREE.Sprite>(null);
  useEffect(() => () => [moon, glow].forEach((t) => t.dispose()), [moon, glow]);
  const anchor = useRef<THREE.Group>(null);
  useFrame((state) => {
    // Fixed direction in the sky, far away: it stays put relative to the horizon as you travel.
    anchor.current?.position.copy(state.camera.position).addScaledVector(MOON_DIR, 330);
    const s = 30 * live.moonSize;
    disc.current?.scale.setScalar(s);
    (disc.current?.material as THREE.SpriteMaterial | undefined)?.color.copy(live.moonColor);
    halo.current?.scale.setScalar(s * (3.2 + live.swell * 0.4));
    const hm = halo.current?.material as THREE.SpriteMaterial | undefined;
    if (hm) {
      hm.color.copy(live.moonColor).lerp(live.accent, 0.15);
      hm.opacity = 0.32 + live.swell * 0.08;
    }
  });
  return (
    <group ref={anchor}>
      <sprite ref={halo}>
        <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <sprite ref={disc}>
        <spriteMaterial map={moon} transparent depthWrite={false} fog={false} />
      </sprite>
    </group>
  );
}

const cloudFrag = /* glsl */ `
uniform sampler2D map; uniform vec3 tint; uniform vec3 rim; uniform float opacity;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(map, vUv);
  vec3 col = mix(tint, rim, clamp(t.g * 1.4, 0.0, 1.0));
  float a = t.a * opacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;
const basicVert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function Clouds({ count }: { count: number }) {
  const live = useEnv();
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: count }, (_, i) => {
      const texture = cloudTexture(100 + i);
      const material = new THREE.ShaderMaterial({
        vertexShader: basicVert,
        fragmentShader: cloudFrag,
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { map: { value: texture }, tint: { value: new THREE.Color() }, rim: { value: new THREE.Color() }, opacity: { value: 1 } },
      });
      const w = 50 + r() * 60;
      // Spread around the whole horizon (a third of them near the moon) so every view has sky.
      const az = i % 3 === 0 ? Math.atan2(MOON_DIR.x, -MOON_DIR.z) + (r() - 0.5) * 0.9 : r() * Math.PI * 2;
      return { texture, material, w, h: w * 0.43, az, dist: 170 + r() * 60, y: 30 + r() * 46, speed: 0.4 + r() * 0.6 };
    });
  }, [count]);
  useEffect(() => () => clouds.forEach((c) => (c.texture.dispose(), c.material.dispose())), [clouds]);
  useFrame((state, dt) => {
    group.current?.position.set(state.camera.position.x, 0, state.camera.position.z);
    clouds.forEach((c, i) => {
      // Shared wind slowly carries every cloud around the horizon (and across the moon).
      c.az += (dt * (live.wind.x * 0.5 + 0.05) * c.speed * (0.7 + live.activity * 0.3)) / c.dist * 6;
      const m = group.current?.children[i];
      if (m) {
        m.position.set(Math.sin(c.az) * c.dist, c.y, -Math.cos(c.az) * c.dist);
        m.lookAt(state.camera.position.x, c.y * 0.6, state.camera.position.z);
      }
      c.material.uniforms.tint.value.copy(live.cloudTint).lerp(live.skyHorizon, 0.25).multiplyScalar(1.25);
      c.material.uniforms.rim.value.copy(live.cloudRim).lerp(live.moonColor, 0.3).lerp(tmp.set("#ffffff"), live.flash * 0.6);
      c.material.uniforms.opacity.value = live.cloudOpacity;
    });
  });
  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <mesh key={i} material={c.material} renderOrder={-8}>
          <planeGeometry args={[c.w, c.h]} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────────────────── midground: street, buildings, poles, wires ───────────────────────── */

const facadeTime = { value: 0 };

function City({ tier }: { tier: Tier }) {
  const live = useEnv();
  const geo = useMemo(() => buildCity(tier), [tier]);
  const { map, emissive } = useMemo(() => facadeTextures(3), []);
  const glow = useMemo(() => glowTexture(), []);
  const mats = useMemo(
    () => ({
      body: new THREE.MeshLambertMaterial({ color: "#1d1950" }),
      facade: (() => {
        const m = new THREE.MeshLambertMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#c9a8ff"), emissiveIntensity: 1 });
        // Subtle life in the windows: each window cell drifts in brightness and occasionally switches off/on.
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = facadeTime;
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nuniform float uTime;\nfloat cellHash(vec2 c){ return fract(sin(dot(c, vec2(41.3, 289.1))) * 43758.5453); }")
            .replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
              vec2 cell = floor(vEmissiveMapUv * 8.0);
              float h = cellHash(cell);
              float slow = 0.82 + 0.18 * sin(uTime * (0.08 + h * 0.12) + h * 40.0);
              float onOff = step(0.035, fract(h * 17.0 + uTime * 0.004 * (0.5 + h)));
              totalEmissiveRadiance *= slow * mix(0.25, 1.0, onOff);`,
            );
        };
        return m;
      })(),
      trim: new THREE.MeshLambertMaterial({ color: "#14113a" }),
      sign: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      pole: new THREE.MeshLambertMaterial({ color: "#100d2c" }),
      // Cables sway with the shared wind: displacement scales with slack (zero at the poles).
      wire: new THREE.ShaderMaterial({
        transparent: true,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color("#0d0b24") }, time: { value: 0 }, wind: { value: new THREE.Vector2() }, gust: { value: 0 } }]),
        vertexShader: `attribute float slack; uniform float time; uniform vec2 wind; uniform float gust;
          #include <fog_pars_vertex>
          void main(){
            vec3 p = position;
            float w = length(wind);
            float sway = sin(time * (1.2 + gust) + p.z * 0.18) * (0.06 + w * 0.05) * slack * (0.4 + gust);
            p.x += sway * sign(wind.x + 0.0001);
            p.y += abs(sway) * 0.35;
            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform vec3 color;
          #include <fog_pars_fragment>
          void main(){ gl_FragColor = vec4(color, 0.9);
          #include <fog_fragment>
          }`,
      }),
      bush: new THREE.MeshLambertMaterial({ color: "#1d2a5a", flatShading: true }),
      curb: new THREE.MeshLambertMaterial({ color: "#2a2668" }),
      dash: new THREE.MeshBasicMaterial({ color: "#8e86d8", transparent: true, opacity: 0.35 }),
      road: new THREE.MeshStandardMaterial({ color: "#2b2766", roughness: 0.6, metalness: 0.2 }),
      lamp: new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
      pool: new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      streak: new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    }),
    [map, emissive, glow],
  );
  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => m.dispose());
      Object.values(geo).forEach((g) => (g instanceof THREE.BufferGeometry ? g.dispose() : null));
      [map, emissive, glow].forEach((t) => t.dispose());
    },
    [mats, geo, map, emissive, glow],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    mats.body.color.copy(live.facade).multiplyScalar(0.7);
    mats.facade.color.copy(live.facade).multiplyScalar(1.6);
    mats.facade.emissive.copy(live.windowColor);
    mats.facade.emissiveIntensity = (0.55 + live.windowLit * 1.1) * (0.96 + Math.sin(t * 0.7) * 0.02 * live.activity) + live.swell * 0.15;
    mats.trim.color.copy(live.facade).multiplyScalar(0.45);
    mats.road.color.copy(live.road);
    mats.road.roughness = 0.85 - live.wet * 0.55;
    mats.road.metalness = 0.1 + live.wet * 0.35;
    mats.curb.color.copy(live.road).multiplyScalar(1.15);
    mats.lamp.color.copy(live.lampColor);
    mats.pool.color.copy(live.lampColor);
    // Lamps breathe very gently; wet roads reflect more of them.
    mats.pool.opacity = (0.22 + live.wet * 0.25) * (0.94 + Math.sin(t * 0.9) * 0.06);
    facadeTime.value = t;
    const wm = mats.wire as THREE.ShaderMaterial;
    wm.uniforms.time.value = t;
    wm.uniforms.wind.value.copy(live.wind);
    wm.uniforms.gust.value = live.gust;
    wm.uniforms.color.value.copy(live.facade).multiplyScalar(0.35);
    mats.streak.color.copy(live.skyHorizon).lerp(live.windowColor, 0.4);
    mats.streak.opacity = 0.12 + live.wet * 0.38;
    mats.bush.color.copy(live.facade).lerp(tmp.set("#1f3b5c"), 0.6).multiplyScalar(0.9);
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -60]} material={mats.road} receiveShadow={false}>
        <planeGeometry args={[ROAD_HALF * 2, 150]} />
      </mesh>
      {/* Wet-road reflections: the vanishing-point glow and lamp pools. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -70]} material={mats.streak}>
        <planeGeometry args={[3.2, 140]} />
      </mesh>
      {geo.lamps.map(([x, y, z]) => (
        <group key={z}>
          <mesh position={[x, y, z]} material={mats.lamp}>
            <boxGeometry args={[0.4, 0.12, 0.22]} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x - 0.4, 0.025, z]} material={mats.pool}>
            <planeGeometry args={[5, 9]} />
          </mesh>
        </group>
      ))}
      <mesh geometry={geo.curbs} material={mats.curb} />
      <mesh geometry={geo.dashes} material={mats.dash} />
      <mesh geometry={geo.bodies} material={mats.body} />
      <mesh geometry={geo.facades} material={mats.facade} />
      <mesh geometry={geo.trims} material={mats.trim} />
      <mesh geometry={geo.signs} material={mats.sign} />
      <mesh geometry={geo.poles} material={mats.pole} />
      <lineSegments geometry={geo.wires} material={mats.wire} />
      <mesh geometry={geo.bushes} material={mats.bush} />
    </group>
  );
}

/* ───────────────────────── atmosphere: rain + floating motes ───────────────────────── */

function Rain({ count }: { count: number }) {
  const live = useEnv();
  const { geometry, material } = useMemo(() => {
    const r = rng(77);
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (r() - 0.5) * 40;
      const y = r() * 24;
      const z = -r() * 60 + 8;
      pos.set([x, y, z, x, y, z], i * 6); // top vertex offset is applied in the shader
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, amount: { value: 0 }, color: { value: new THREE.Color() }, origin: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector2() } },
      // Drops fall 18 u/s; the shared wind pushes them sideways while falling and slants each streak.
      vertexShader: `uniform float time; uniform vec3 origin; uniform vec2 wind;
        void main(){
          vec3 p = position;
          float isTop = mod(float(gl_VertexID), 2.0); // odd vertex = top of the streak
          float y = mod(p.y - time * 18.0, 24.0);
          float fall = 24.0 - y;
          p.y = y + isTop * 0.7;
          p.x += origin.x + wind.x * fall * 0.06 - isTop * wind.x * 0.06;
          p.z += origin.z + wind.y * fall * 0.06 - isTop * wind.y * 0.06;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform float amount; uniform vec3 color; void main(){ gl_FragColor = vec4(color, 0.32 * amount); }`,
    });
    return { geometry: g, material: m };
  }, [count]);
  const ref = useRef<THREE.LineSegments>(null);
  useEffect(() => () => (geometry.dispose(), material.dispose()), [geometry, material]);
  useFrame((state) => {
    material.uniforms.time.value = state.clock.elapsedTime;
    material.uniforms.amount.value = live.rain;
    material.uniforms.color.value.copy(live.cloudRim);
    material.uniforms.origin.value.set(state.camera.position.x, 0, state.camera.position.z - 8);
    material.uniforms.wind.value.copy(live.wind);
    if (ref.current) ref.current.visible = live.rain > 0.02;
  });
  return <lineSegments ref={ref} geometry={geometry} material={material} frustumCulled={false} />;
}

function Motes({ count }: { count: number }) {
  const live = useEnv();
  const { geometry, material } = useMemo(() => {
    const r = rng(31);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([(r() - 0.5) * 18, 0.6 + r() * 7, -r() * 40], i * 3);
      seed[i] = r() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, color: { value: new THREE.Color() }, activity: { value: 0.4 }, drift: { value: new THREE.Vector2() }, amount: { value: 0.5 }, cam: { value: new THREE.Vector3() } },
      vertexShader: `attribute float seed; uniform float time; uniform float activity; uniform vec2 drift; uniform float amount; uniform vec3 cam; varying float vA;
        void main(){ vec3 p = position; float t = time * (0.15 + activity * 0.35) + seed;
          // World-anchored motes wrapped into a box around the camera: they drift past as you travel.
          p.x = mod(p.x + drift.x * 0.5 - cam.x + 9.0, 18.0) - 9.0 + cam.x;
          p.z = mod(p.z + drift.y * 0.5 - cam.z + 30.0, 40.0) - 30.0 + cam.z;
          p.y += cam.y - 1.8;
          p.x += sin(t * 0.9) * 0.6; p.y += sin(t * 0.6 + seed) * 0.5; p.z += cos(t * 0.5) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = (18.0 / -mv.z) * (0.6 + 0.4 * sin(t * 2.0));
          vA = (0.35 + 0.65 * activity) * amount; }`,
      fragmentShader: `uniform vec3 color; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(color, (0.5 - d) * 1.6 * vA); }`,
    });
    return { geometry: g, material: m };
  }, [count]);
  useEffect(() => () => (geometry.dispose(), material.dispose()), [geometry, material]);
  useFrame((state) => {
    material.uniforms.time.value = state.clock.elapsedTime;
    material.uniforms.activity.value = live.activity;
    material.uniforms.color.value.copy(live.particleColor).lerp(live.accent, 0.3);
    material.uniforms.drift.value.copy(live.windOffset);
    material.uniforms.amount.value = 0.3 + live.dust + live.level * 0.3;
    material.uniforms.cam.value.copy(state.camera.position);
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/* ───────────────────────── foreground: floating album covers ───────────────────────── */

const loader = new THREE.TextureLoader();
loader.setCrossOrigin("anonymous");

function useCoverTexture(albumId: string, onColor?: (hex: string) => void) {
  const rec = useAlbumArtwork(albumId, true);
  const fallback = useMemo(() => {
    // Generated gradient first, swapped for the AURA lo-fi illustration as soon as it loads (same origin).
    const t = fallbackCoverTexture(albumId);
    loader.load(lofiArtFor({ kind: "album", id: albumId }).srcSmall, (img) => {
      (t as THREE.Texture).image = img.image;
      t.needsUpdate = true;
      img.dispose();
    });
    return t;
  }, [albumId]);
  const [real, setReal] = useState<THREE.Texture | null>(null);
  const url = rec?.albumArtworkUrl;
  const colorRef = useRef(onColor);
  useEffect(() => {
    colorRef.current = onColor;
  });
  useEffect(() => {
    if (!url) return;
    let alive = true;
    let loaded: THREE.Texture | null = null;
    loader.load(
      sizedImage(url, 300),
      (t) => {
        loaded = t;
        if (!alive) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace;
        setReal(t);
        const c = dominantColor(t.image as CanvasImageSource);
        if (c) colorRef.current?.(c);
      },
      undefined,
      () => undefined, // CORS/network failure → keep the generated cover
    );
    return () => {
      alive = false;
      loaded?.dispose();
      setReal(null);
    };
  }, [url]);
  useEffect(() => () => fallback.dispose(), [fallback]);
  return real ?? fallback;
}

interface CoverProps {
  albumId: string;
  position: [number, number, number];
  size: number;
  interactive: boolean;
  phase: number;
  onColor?: (hex: string) => void;
  highlight?: boolean;
}

function FloatingCover({ albumId, position, size, interactive, phase, onColor, highlight }: CoverProps) {
  const router = useRouter();
  const live = useEnv();
  const texture = useCoverTexture(albumId, onColor);
  const group = useRef<THREE.Group>(null);
  const frame = useRef<THREE.MeshBasicMaterial>(null);
  const hover = useRef(0);
  const target = useRef({ hovered: false, rx: 0, ry: 0 });

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const k = 1 - Math.exp(-dt * 6);
    hover.current += ((target.current.hovered ? 1 : 0) - hover.current) * k;
    g.position.set(position[0], position[1] + Math.sin(t * 0.6 + phase) * 0.12 * (0.5 + live.activity * 0.5), position[2]);
    // Face the camera softly, then add the pointer tilt.
    const yaw = Math.atan2(state.camera.position.x - g.position.x, state.camera.position.z - g.position.z) * 0.6;
    g.rotation.y += (yaw + target.current.ry * hover.current + Math.sin(t * 0.3 + phase) * 0.05 - g.rotation.y) * k;
    g.rotation.x += (target.current.rx * hover.current - g.rotation.x) * k;
    g.scale.setScalar(1 + hover.current * 0.08 + (highlight ? live.swell * 0.04 : 0));
    if (frame.current) {
      frame.current.opacity = 0.1 + hover.current * 0.25 + (highlight ? 0.08 : 0);
      frame.current.color.copy(live.accent).lerp(tmp.set("#ffffff"), 0.6);
    }
  });

  const isDomControl = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    !!(e.nativeEvent.target as Element | null)?.closest?.("a, button, input, [role='button'], [role='dialog'], nav, aside, section[aria-label='Player'], section[aria-label='Mini player']");

  return (
    <group ref={group} position={position}>
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[size * 1.08, size * 1.08]} />
        <meshBasicMaterial ref={frame} transparent opacity={0.12} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh
        onPointerMove={(e) => {
          if (!interactive || isDomControl(e)) return (target.current.hovered = false);
          e.stopPropagation();
          target.current.hovered = true;
          const uv = e.uv ?? new THREE.Vector2(0.5, 0.5);
          target.current.ry = (uv.x - 0.5) * 0.5;
          target.current.rx = -(uv.y - 0.5) * 0.4;
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          target.current.hovered = false;
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          if (!interactive || isDomControl(e)) return;
          e.stopPropagation();
          // Screen-space rectangle of the cover so the DOM transition starts exactly here.
          const box = new THREE.Box3().setFromObject(e.object);
          const pts = [new THREE.Vector3(box.min.x, box.min.y, box.max.z), new THREE.Vector3(box.max.x, box.max.y, box.max.z)].map((p) => p.project(e.camera));
          const W = window.innerWidth;
          const H = window.innerHeight;
          const xs = pts.map((p) => ((p.x + 1) / 2) * W);
          const ys = pts.map((p) => ((1 - p.y) / 2) * H);
          const rect = { x: Math.min(...xs), y: Math.min(...ys), width: Math.abs(xs[1] - xs[0]), height: Math.abs(ys[1] - ys[0]) };
          useWorld.getState().focus();
          useUI.getState().startTransition({ seed: albumId, colors: albumPalette(albumId), imageUrl: undefined, rect, href: `/albums/${albumId}` });
          router.push(`/albums/${albumId}`);
        }}
      >
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

const FEATURED_COVERS = [
  "daniel-caesar-freudian", "mariah-carey-daydream", "lany-malibu-nights", "the-script-science-and-faith",
  "frank-ocean-blonde", "sza-sos", "giveon-take-time", "arthur-nery-letters-never-sent",
];

function Covers({ tier }: { tier: Tier }) {
  const currentId = usePlayer((s) => s.queue[s.index]);
  const onHome = useWorld((s) => s.onHome);
  const heroProgress = useWorld((s) => s.heroProgress);
  const interactive = onHome && heroProgress < 0.98;
  const currentAlbum = currentId ? getTrack(currentId)?.albumId : undefined;
  const n = tier === "high" ? 8 : 4;
  const slots: Array<[number, number, number]> = [
    [-2.6, 3.0, -9], [2.7, 3.6, -13], [-2.9, 4.2, -19], [2.5, 2.7, -24], [-2.2, 3.4, -30], [3.0, 4.4, -35], [-3.1, 2.9, -41], [2.2, 3.8, -47],
  ];
  // Away from home only the now-playing cover floats in the scene, so content stays uncluttered.
  const albums = onHome ? FEATURED_COVERS.filter((a) => a !== currentAlbum).slice(0, n) : [];
  const setAccent = useWorld((s) => s.setAccent);
  return (
    <group>
      {currentAlbum && (
        <FloatingCover key={`now-${currentAlbum}`} albumId={currentAlbum} position={[0.2, 3.3, -15.5]} size={2.6} interactive={interactive} phase={0.5} highlight onColor={setAccent} />
      )}
      {albums.map((id, i) => (
        <FloatingCover key={id} albumId={id} position={slots[i]} size={1.7} interactive={interactive} phase={i * 1.3} />
      ))}
    </group>
  );
}

/* ───────────────────────── camera ───────────────────────── */

const tmp3 = new THREE.Vector3();
const lookDir = new THREE.Vector3();

/** Shared, mutable journey state (read by the environment controller; mirrored to window for tests). */
type JourneyState = { u: number; v: number; moving: boolean };

/**
 * Moves the camera along the world's single path (lib/journey.ts). The page sets a target u; the
 * rig glides there with natural acceleration/deceleration — scrolling follows closely, choosing a
 * destination travels the whole way at a walking pace. Never a cut, never a teleport.
 */
function CameraRig({ finePointer, journey }: { finePointer: boolean; journey: JourneyState }) {
  const live = useEnv();
  const pos = useMemo(() => new THREE.Vector3(), []);
  const first = useRef(true);
  const lastPlace = useRef("");
  useFrame((state, dt) => {
    const w = useWorld.getState();
    const d = Math.min(dt, 0.1);
    if (first.current) {
      journey.u = w.journeyTarget;
      first.current = false;
    } else {
      const r = stepTravel(journey.u, journey.v, w.journeyTarget, d, w.journeyMode);
      journey.u = r.u;
      journey.v = r.v;
    }
    journey.moving = Math.abs(journey.v) > 1e-3;
    samplePath(journey.u, pos, lookDir);
    const t = state.clock.elapsedTime;
    // Idle life: a slow breath and a hint of pointer parallax (fine pointers only).
    pos.x += Math.sin(t * 0.07) * 0.12 + (finePointer ? state.pointer.x * 0.3 : 0);
    pos.y += Math.sin(t * 0.11) * 0.05 + (finePointer ? state.pointer.y * 0.15 : 0);
    if (live.focus > 0) pos.addScaledVector(lookDir, live.focus * 0.8); // album selection push-in
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.position.copy(pos);
    cam.lookAt(tmp3.copy(pos).add(lookDir));
    // Report where we are (cheap; the store ignores unchanged values).
    const place = placeAt(journey.u).id;
    if (place !== lastPlace.current) {
      lastPlace.current = place;
      w.setPlace(place);
    }
    const win = window as Window & { __auraJourney?: { u: number; target: number; place: string; camera: number[]; moving: boolean } };
    win.__auraJourney = { u: journey.u, target: w.journeyTarget, place, camera: [cam.position.x, cam.position.y, cam.position.z], moving: journey.moving };
  });
  return null;
}

/* ───────────────────────── frame scheduling ───────────────────────── */

/**
 * Frame scheduling. The world renders on demand, at the display's own refresh rate (60, 90, 120,
 * 144 Hz…) whenever it can be seen, and an adaptive governor keeps it smooth on weaker hardware:
 *  - resolution first (PerformanceMonitor lowers/raises the canvas DPR),
 *  - then, only if frames still miss their deadline at the lowest DPR, a 60 → 30 fps cap,
 *    lifted again once there is headroom.
 * Behind a content page (world dimmed ≥ 0.6): 30 fps. Fully covered: 4 fps. Background tab: none.
 * Settings → Smoothness can pin 60 or 30.
 * Measured numbers are exposed on window.__auraFrames for diagnostics and tests.
 */
type FrameStats = { fps: number; p50: number; p95: number; refresh: number; cap: number | "display"; dpr: number; mode: string };
declare global {
  interface Window {
    __auraFrames?: FrameStats;
  }
}

function Ticker({ journey, dprRef }: { journey: JourneyState; dprRef: React.MutableRefObject<number> }) {
  const invalidate = useThree((s) => s.invalidate);
  const mode = useSettings((s) => s.smoothness);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let prevRaf = 0;
    const rafGaps: number[] = []; // display refresh interval estimate
    const drawn: number[] = []; // timestamps of frames we asked for
    let governorCap = Infinity; // auto mode: Infinity = display rate
    let slowSince = 0;
    let fastSince = 0;
    let lastActivity = performance.now();
    const onActivity = () => (lastActivity = performance.now());
    window.addEventListener("pointermove", onActivity, { passive: true });
    window.addEventListener("wheel", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);
    window.addEventListener("touchstart", onActivity, { passive: true });
    let statsAt = 0;
    let framesAtStats = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (prevRaf) {
        rafGaps.push(now - prevRaf);
        if (rafGaps.length > 120) rafGaps.shift();
      }
      prevRaf = now;
      if (document.hidden) return;
      const w = useWorld.getState();
      const travelling = journey.moving || Math.abs(journey.u - w.journeyTarget) > 1e-3;
      const playing = usePlayer.getState().playing;
      const sorted = [...rafGaps].sort((a, b) => a - b);
      const refreshMs = sorted.length > 10 ? sorted[Math.floor(sorted.length / 2)] : 1000 / 60;

      let cap: number;
      if (w.dim > 0.9 && !travelling) cap = 4; // a page covers the world
      else if (w.dim >= 0.6 && !travelling) cap = 30; // a content page sits over a dimmed world: keep the main thread for the page
      else if (mode === "saver") cap = 30;
      else if (mode === "balanced") cap = 60;
      else if (!travelling && !playing && now - lastActivity > 60_000) cap = 30; // untouched for a minute, nothing playing
      else cap = governorCap;

      const minGap = Number.isFinite(cap) ? 1000 / cap - 2 : 0;
      if (now - last >= minGap) {
        last = now;
        drawn.push(now);
        invalidate();
      }
      while (drawn.length && now - drawn[0] > 2000) drawn.shift();

      // Governor (auto mode only): deadlines missed while already at the lowest resolution → cap.
      if (mode === "auto" && drawn.length > 20 && cap !== 4) {
        const gaps = drawn.slice(1).map((t, k) => t - drawn[k]).sort((a, b) => a - b);
        const p90 = gaps[Math.floor(gaps.length * 0.9)];
        const target = Number.isFinite(governorCap) ? 1000 / governorCap : refreshMs;
        const atMinDpr = dprRef.current <= 0.76;
        if (p90 > target * 1.6 && atMinDpr) {
          fastSince = 0;
          if (!slowSince) slowSince = now;
          if (now - slowSince > 3000) {
            governorCap = Number.isFinite(governorCap) ? 30 : 60;
            slowSince = 0;
          }
        } else if (p90 < target * 1.15) {
          slowSince = 0;
          if (!fastSince) fastSince = now;
          if (now - fastSince > 6000 && Number.isFinite(governorCap)) {
            governorCap = governorCap === 30 ? 60 : Infinity;
            fastSince = 0;
          }
        } else slowSince = fastSince = 0;
      }

      if (now - statsAt > 1000) {
        const realFrames = (window as Window & { __auraWorldFrames?: number }).__auraWorldFrames ?? 0;
        const renderedPerSecond = statsAt ? Math.round(((realFrames - framesAtStats) * 1000) / (now - statsAt)) : 0;
        framesAtStats = realFrames;
        statsAt = now;
        const gaps = drawn.slice(1).map((t, k) => t - drawn[k]).sort((a, b) => a - b);
        const n = gaps.length;
        window.__auraFrames = {
          fps: renderedPerSecond, // frames actually rendered in the last second
          p50: n ? +gaps[Math.floor(n * 0.5)].toFixed(1) : 0,
          p95: n ? +gaps[Math.floor(n * 0.95)].toFixed(1) : 0,
          refresh: Math.round(1000 / refreshMs),
          cap: Number.isFinite(cap) ? cap : "display",
          dpr: dprRef.current,
          mode,
        };
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onActivity);
      window.removeEventListener("wheel", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("touchstart", onActivity);
    };
  }, [invalidate, journey, mode, dprRef]);
  return null;
}

/** Hooks the real-audio analyser to the global element once playback has started (user gesture). */
function AudioAnalysisBridge() {
  const enabled = useSettings((s) => s.reactiveWorld);
  useEffect(() => {
    const audio = (window as Window & { __auraAudio?: HTMLAudioElement }).__auraAudio;
    if (!audio) return;
    const attach = () => attachAnalysis(audio, enabled);
    if (!audio.paused) attach();
    audio.addEventListener("playing", attach);
    return () => audio.removeEventListener("playing", attach);
  }, [enabled]);
  return null;
}

/**
 * Places other than the opening city are mounted progressively (shortly after the first frame, or
 * immediately when the journey heads their way) and then stay mounted: the scene is never torn down
 * and rebuilt during travel. Far-away groups are hidden to save draw calls.
 */
function useProgressiveMount() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 1200);
    const unsub = useWorld.subscribe((w) => w.journeyTarget > 2.6 && setReady(true));
    return () => (window.clearTimeout(id), unsub());
  }, []);
  return ready;
}

function Cull({ near, children }: { near: [number, number]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const journey = useJourney();
  useFrame(() => {
    if (ref.current) ref.current.visible = journey.u >= near[0] && journey.u <= near[1];
  });
  return <group ref={ref}>{children}</group>;
}

const JourneyCtx = createContext<JourneyState | null>(null);
const useJourney = () => useContext(JourneyCtx)!;

/* ───────────────────────── canvas ───────────────────────── */

export default function LofiWorld({ tier, finePointer }: { tier: Tier; finePointer: boolean }) {
  const live = useMemo(() => createLive(), []);
  const journey = useMemo<JourneyState>(() => ({ u: useWorld.getState().journeyTarget, v: 0, moving: false }), []);
  const more = useProgressiveMount();
  const [dpr, setDpr] = useState(tier === "high" ? 1.5 : 1.1);
  const dprRef = useRef(dpr);
  useEffect(() => {
    dprRef.current = dpr;
  }, [dpr]);
  const [eventSource, setEventSource] = useState<HTMLElement | undefined>(undefined);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- document.body is only available after mount
    setEventSource(document.body);
  }, []);
  return (
    <Canvas
      dpr={dpr}
      frameloop="demand"
      flat
      eventSource={eventSource}
      eventPrefix="client"
      camera={{ position: [0, 2, 9], fov: 52, near: 0.1, far: 900 }}
      gl={{ antialias: tier === "high", powerPreference: "high-performance", alpha: false, stencil: false }}
      style={{ pointerEvents: "none" }}
      aria-hidden
    >
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))} onIncline={() => setDpr((d) => Math.min(tier === "high" ? 1.75 : 1.25, d + 0.15))} />
      <fog attach="fog" args={["#2a2160", 30, 190]} />
      <EnvCtx.Provider value={live}>
        <JourneyCtx.Provider value={journey}>
          <EnvironmentController live={live} journey={journey} />
          <Lights />
          <Sky />
          <Moon />
          <Clouds count={tier === "high" ? 10 : 5} />
          <Terrain tier={tier} />
          {/* The opening street is always there; the rest of the world streams in right after. */}
          <Cull near={[0, 10.2]}>
            <City tier={tier} />
            <TrafficLight />
            <Bicycle />
            <Covers tier={tier} />
          </Cull>
          <Districts tier={tier} />
          <Viaduct />
          {more && (
            <>
              <Bridge tier={tier} />
              <Lanterns />
              <CherryTrees tier={tier} />
              <Cull near={[3.5, 12]}>
                <Boats tier={tier} />
              </Cull>
              <Rooftop />
              <Cull near={[7.6, 10.4]}>
                <RooftopCat />
              </Cull>
              <Garden tier={tier} />
              <FloatingNotes tier={tier} />
              <Landmarks />
            </>
          )}
          <Rain count={tier === "high" ? 1600 : 500} />
          <Motes count={tier === "high" ? 160 : 60} />
          <Flutter kind="petals" count={tier === "high" ? 260 : 90} />
          <Flutter kind="leaves" count={tier === "high" ? 140 : 50} />
          <ShootingStars />
          <Haze />
          <CameraRig finePointer={finePointer} journey={journey} />
          <AudioAnalysisBridge />
        </JourneyCtx.Provider>
      </EnvCtx.Provider>
      <Ticker journey={journey} dprRef={dprRef} />
    </Canvas>
  );
}

function Lights() {
  const live = useEnv();
  const amb = useRef<THREE.HemisphereLight>(null);
  const moon = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    if (amb.current) {
      amb.current.color.copy(live.skyHorizon).lerp(live.ambient, 0.5);
      amb.current.groundColor.copy(live.road).multiplyScalar(0.6);
      amb.current.intensity = 1.25 + live.swell * 0.2 + live.flash * 1.4;
    }
    if (moon.current) {
      moon.current.color.copy(live.sunColor).lerp(live.accent, 0.1);
      moon.current.intensity = 0.9 + live.sunset * 0.5;
    }
  });
  return (
    <>
      <hemisphereLight ref={amb} args={["#8b6fd6", "#1a163d", 1.2]} />
      <directionalLight ref={moon} position={[MOON_DIR.x * 100, MOON_DIR.y * 100, MOON_DIR.z * 100]} intensity={1} />
    </>
  );
}
