"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { WORLD_UNIFORMS, mergeParts } from "@/components/world/places/shared";

/** Shoreline of the south land (x where the sand meets the sea), as a function of z. */
export const shoreX = (z: number) => 33 + Math.sin(z * 0.045) * 4 + Math.sin(z * 0.013 + 1.3) * 3;
export const WATER_Y = -0.35;

const waterVertex = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  // Gentle swell, stronger out on the open sea than in the canal.
  float open = smoothstep(30.0, 90.0, w.x) * smoothstep(-150.0, -220.0, w.z);
  w.y += (sin(w.x * 0.09 + uTime * 0.6) * 0.16 + sin(w.z * 0.12 + w.x * 0.05 + uTime * 0.45) * 0.12) * (0.25 + open);
  vWorld = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const waterFragment = /* glsl */ `
uniform float uTime; uniform float uLevel; uniform vec3 uMoonDir;
uniform vec3 uWater; uniform vec3 uSky; uniform vec3 uHorizon; uniform vec3 uMoon; uniform float uStars; uniform vec3 uLights;
varying vec3 vWorld;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  float open = smoothstep(30.0, 90.0, p.x) * smoothstep(-150.0, -220.0, p.y);
  float a = 0.35 + 0.65 * open;
  vec3 n = normalize(vec3(
    (0.07 * sin(p.x * 0.21 + t * 0.9) + 0.05 * sin(p.x * 0.53 - p.y * 0.31 + t * 1.4) + 0.035 * sin(dot(p, vec2(1.3, 0.7)) + t * 2.1)) * a,
    1.0,
    (0.07 * cos(p.y * 0.17 + t * 0.7) + 0.05 * cos(p.y * 0.47 + p.x * 0.27 + t * 1.2) + 0.035 * cos(dot(p, vec2(-0.9, 1.4)) + t * 1.8)) * a));
  vec3 V = normalize(vWorld - cameraPosition);
  vec3 R = reflect(V, n);
  float fres = pow(1.0 - max(dot(-V, n), 0.0), 3.0);
  vec3 sky = mix(uHorizon, uSky, smoothstep(0.0, 0.5, R.y));
  vec3 col = mix(uWater, sky, 0.18 + 0.55 * fres);
  // Moon path: a sharp core plus sparkling glitter that breathes (very slightly) with the music.
  float md = max(dot(R, uMoonDir), 0.0);
  float core = pow(md, 420.0);
  // Glitter: tiny soft points (not cells) that twinkle; finer and fainter close to the viewer.
  vec2 gp = p * 7.0;
  vec2 gc = floor(gp);
  float gh = hash(gc + floor(t * 2.0 + hash(gc) * 4.0));
  float dot_ = smoothstep(0.32, 0.0, length(fract(gp) - 0.5));
  float far = smoothstep(4.0, 30.0, length(vWorld - cameraPosition));
  float sparkle = step(0.9 - uLevel * 0.04, gh) * dot_ * pow(md, 40.0) * (0.35 + 0.65 * far);
  col += uMoon * (core * 2.4 + sparkle * (0.9 + uLevel * 0.6) + pow(md, 8.0) * 0.06);
  // Stars reflected in calm water.
  float st = step(0.9984, hash3(floor(R * 260.0))) * smoothstep(0.08, 0.35, R.y);
  col += vec3(0.82, 0.86, 1.0) * st * uStars * 0.55;
  // Warm city lights trembling on the canal.
  float canal = smoothstep(-130.0, -140.0, p.y) * smoothstep(-182.0, -172.0, p.y);
  vec2 sp = vec2(p.x * 3.0, p.y * 0.6 + t * 0.8);
  float shimmer = step(0.94, hash(floor(sp))) * smoothstep(0.5, 0.1, abs(fract(sp.x) - 0.5));
  col += uLights * shimmer * canal * 0.22;
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

const sandFragment = /* glsl */ `
uniform vec3 uSand; uniform float uTime;
varying vec3 vWorld; varying float vWet;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  float grain = hash(floor(vWorld.xz * 9.0)) * 0.08;
  vec3 col = uSand * (0.85 + grain) * mix(1.0, 0.6, vWet);
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

const foamFragment = /* glsl */ `
uniform float uTime; uniform vec3 uFoam;
varying vec2 vUv; varying vec3 vWorld;
#include <fog_pars_fragment>
float hash(float x) { return fract(sin(x * 91.7) * 43758.5453); }
void main() {
  // Waves wash up and slide back: a band that moves across the strip, broken into soft blobs.
  float wave = 0.5 + 0.5 * sin(uTime * 0.7 + vWorld.z * 0.05);
  float edge = smoothstep(wave - 0.25, wave, vUv.x) * smoothstep(wave + 0.12, wave, vUv.x);
  float breakup = 0.6 + 0.4 * sin(vWorld.z * 1.7 + uTime * 0.9) * sin(vWorld.z * 0.43 - uTime * 0.6);
  float a = edge * breakup * 0.55;
  if (a < 0.02) discard;
  gl_FragColor = vec4(uFoam, a);
  #include <fog_fragment>
}`;

export function Terrain({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const { water, sand, foam, ground, edges, path } = useMemo(() => {
    const fogU = THREE.UniformsLib.fog;
    const water = new THREE.ShaderMaterial({
      fog: true,
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      uniforms: THREE.UniformsUtils.merge([
        fogU,
        { uWater: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uMoon: { value: new THREE.Color() }, uStars: { value: 1 }, uLights: { value: new THREE.Color() } },
      ]),
    });
    Object.assign(water.uniforms, { uTime: WORLD_UNIFORMS.uTime, uLevel: WORLD_UNIFORMS.uLevel, uMoonDir: WORLD_UNIFORMS.uMoonDir });
    const sand = new THREE.ShaderMaterial({
      fog: true,
      vertexShader: `varying vec3 vWorld; varying float vWet; attribute float wet;
        #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; vWet = wet; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: sandFragment,
      uniforms: THREE.UniformsUtils.merge([fogU, { uSand: { value: new THREE.Color("#6d6390") } }]),
    });
    const foam = new THREE.ShaderMaterial({
      fog: true,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: foamFragment,
      uniforms: THREE.UniformsUtils.merge([fogU, { uFoam: { value: new THREE.Color("#dfe6ff") } }]),
    });
    foam.uniforms.uTime = WORLD_UNIFORMS.uTime;
    const ground = new THREE.MeshLambertMaterial({ color: "#1b1748" });
    const edges = new THREE.MeshLambertMaterial({ color: "#2a2560" });
    const path = new THREE.MeshLambertMaterial({ color: "#3a3478" });
    return { water, sand, foam, ground, edges, path };
  }, []);

  const geos = useMemo(() => {
    const seg = tier === "high" ? 1 : 0.5;
    const waterGeo = new THREE.PlaneGeometry(1500, 1100, Math.round(150 * seg), Math.round(110 * seg));
    waterGeo.rotateX(-Math.PI / 2);
    waterGeo.translate(150, WATER_Y, -420);
    // North land (the city) and south land (rooftop district), slightly below the road.
    const north = new THREE.PlaneGeometry(380, 360);
    north.rotateX(-Math.PI / 2);
    north.translate(-128, -0.04, 44);
    const south = new THREE.PlaneGeometry(338, 165);
    south.rotateX(-Math.PI / 2);
    south.translate(-151, -0.02, -259.5);
    const landGeo = mergeParts([north, south]);
    // Stone embankments along the canal and the city's sea wall.
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const edgeGeo = mergeParts([box(380, 1.8, 1, -128, -0.75, -136.4), box(338, 1.8, 1, -151, -0.75, -176.6), box(1, 1.8, 360, 62.2, -0.75, 44)]);
    // Shore walk from the bridge toward the beach.
    const pathGeo = new THREE.PlaneGeometry(26, 3.2);
    pathGeo.rotateX(-Math.PI / 2);
    pathGeo.translate(10, 0.015, -185.5);
    // Beach: a strip that slopes from the land down under the water along a curving shoreline.
    const zs = tier === "high" ? 90 : 45;
    const xs = 14;
    const pos: number[] = [];
    const wet: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= zs; j++) {
      const z = -177 - (j / zs) * 160;
      const sx = shoreX(z);
      for (let i = 0; i <= xs; i++) {
        const x = 12 + (i / xs) * (sx + 10 - 12);
        const d = x - sx; // >0 = under water
        const y = d < -6 ? -0.01 : -0.01 - (d + 6) * 0.075;
        pos.push(x, y, z);
        wet.push(THREE.MathUtils.clamp((d + 3.5) / 3.5, 0, 1));
      }
    }
    for (let j = 0; j < zs; j++)
      for (let i = 0; i < xs; i++) {
        const a = j * (xs + 1) + i;
        const b = a + xs + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const sandGeo = new THREE.BufferGeometry();
    sandGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    sandGeo.setAttribute("wet", new THREE.Float32BufferAttribute(wet, 1));
    sandGeo.setIndex(idx);
    sandGeo.computeVertexNormals();
    // Foam ribbon hugging the waterline.
    const fpos: number[] = [];
    const fuv: number[] = [];
    const fidx: number[] = [];
    for (let j = 0; j <= zs; j++) {
      const z = -177 - (j / zs) * 160;
      const sx = shoreX(z) - 0.8;
      fpos.push(sx - 2.2, WATER_Y + 0.12, z, sx + 2.6, WATER_Y + 0.05, z);
      fuv.push(0, j / zs, 1, j / zs);
      if (j < zs) fidx.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3);
    }
    const foamGeo = new THREE.BufferGeometry();
    foamGeo.setAttribute("position", new THREE.Float32BufferAttribute(fpos, 3));
    foamGeo.setAttribute("uv", new THREE.Float32BufferAttribute(fuv, 2));
    foamGeo.setIndex(fidx);
    return { waterGeo, landGeo, edgeGeo, pathGeo, sandGeo, foamGeo };
  }, [tier]);

  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      [water, sand, foam, ground, edges, path].forEach((m) => m.dispose());
    },
    [geos, water, sand, foam, ground, edges, path],
  );

  useFrame(() => {
    const u = water.uniforms;
    u.uWater.value.copy(live.water);
    u.uSky.value.copy(live.skyMid);
    u.uHorizon.value.copy(live.skyHorizon).lerp(live.fog, 0.4);
    u.uMoon.value.copy(live.moonColor);
    u.uStars.value = live.stars * live.cloudOpacity < 0.6 ? live.stars : live.stars * 0.7;
    u.uLights.value.copy(live.lampColor).lerp(live.windowColor, 0.5);
    ground.color.copy(live.facade).multiplyScalar(0.62);
    edges.color.copy(live.facade).multiplyScalar(1.05);
    path.color.copy(live.road).multiplyScalar(1.1);
    sand.uniforms.uSand.value.set("#7a6f9e").lerp(live.skyHorizon, 0.12);
  });

  return (
    <group>
      <mesh geometry={geos.waterGeo} material={water} frustumCulled={false} />
      <mesh geometry={geos.landGeo} material={ground} />
      <mesh geometry={geos.edgeGeo} material={edges} />
      <mesh geometry={geos.pathGeo} material={path} />
      <mesh geometry={geos.sandGeo} material={sand} />
      <mesh geometry={geos.foamGeo} material={foam} renderOrder={2} />
    </group>
  );
}
