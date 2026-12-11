"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { districtMaterial, rng } from "@/components/world/places/shared";

interface Lot {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

/** Keep the camera's flight corridor (bridge → beach → rooftop → garden) clear of tall buildings. */
function blocked(x: number, z: number, w: number, d: number, h: number) {
  const pad = (ax: number, az: number, bx: number, bz: number) => x + w / 2 > ax && x - w / 2 < bx && z + d / 2 > az && z - d / 2 < bz;
  if (pad(-34, -340, 120, -178) && h > 8) return true; // rooftop → garden corridor and beach
  if (pad(-26, -210, -6, -186)) return true; // the rooftop tower itself
  return false;
}

function lots(seed: number, count: number, area: { x0: number; x1: number; z0: number; z1: number }, hMin: number, hMax: number, tallBias: (x: number, z: number) => number): Lot[] {
  const r = rng(seed);
  const out: Lot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 12) {
    const w = 8 + r() * 12;
    const d = 8 + r() * 12;
    const x = area.x0 + r() * (area.x1 - area.x0);
    const z = area.z0 + r() * (area.z1 - area.z0);
    const h = hMin + Math.pow(r(), 1.6) * (hMax - hMin) * tallBias(x, z);
    if (blocked(x, z, w, d, h)) continue;
    if (out.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 1.2 && Math.abs(o.z - z) < (o.d + d) / 2 + 1.2)) continue;
    out.push({ x, z, w, d, h: Math.max(hMin, h) });
  }
  return out;
}

/**
 * The rest of the city: hundreds of buildings with softly glowing windows, all in ONE instanced draw
 * call. North of the canal they surround the street (and form the panorama seen from the rooftop);
 * south of it they are the distant skyline seen from the street and the rooftop's neighbours.
 */
export function Districts({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const k = tier === "high" ? 1 : 0.45;
  const { mesh, signs, beacons } = useMemo(() => {
    const away = (x: number) => 0.6 + Math.min(1, Math.abs(x) / 160) * 0.9;
    const all: Lot[] = [
      ...lots(11, Math.round(120 * k), { x0: -250, x1: -24, z0: -126, z1: 150 }, 10, 44, away),
      ...lots(12, Math.round(110 * k), { x0: 24, x1: 58, z0: -126, z1: 150 }, 10, 38, away),
      ...lots(13, Math.round(60 * k), { x0: -18, x1: 18, z0: 30, z1: 170 }, 12, 40, () => 1),
      ...lots(14, Math.round(90 * k), { x0: -300, x1: -36, z0: -335, z1: -186 }, 9, 46, () => 1),
      ...lots(15, Math.round(26 * k), { x0: -34, x1: 6, z0: -335, z1: -256 }, 8, 22, () => 1),
    ];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const seeds = new Float32Array(all.length);
    const m = new THREE.InstancedMesh(geo, districtMaterial(), all.length);
    const o = new THREE.Object3D();
    all.forEach((l, i) => {
      o.position.set(l.x, l.h / 2, l.z);
      o.scale.set(l.w, l.h, l.d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      seeds[i] = (i * 0.618) % 1;
    });
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();

    // Soft neon signs on some street-facing corners (pastel, not saturated), gently flickering.
    const r = rng(77);
    const signLots = all.filter((l) => l.h > 14 && r() < 0.18).slice(0, tier === "high" ? 26 : 10);
    const signGeo = new THREE.PlaneGeometry(1, 1);
    const sm = new THREE.InstancedMesh(signGeo, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: true }), signLots.length);
    const palette = ["#f5b8d4", "#a9d8f5", "#c9b5ff", "#ffd7a8"].map((c) => new THREE.Color(c));
    signLots.forEach((l, i) => {
      const facing = l.z > -136 ? (l.x < 0 ? 1 : -1) : 1;
      o.rotation.set(0, l.z > -136 ? (facing * Math.PI) / 2 : 0, 0);
      o.position.set(l.z > -136 ? l.x + (facing * l.w) / 2 + facing * 0.2 : l.x, l.h * (0.45 + r() * 0.35), l.z > -136 ? l.z : l.z + l.d / 2 + 0.2);
      o.scale.set(1.1, 3.5 + r() * 3, 1);
      o.updateMatrix();
      sm.setMatrixAt(i, o.matrix);
      sm.setColorAt(i, palette[i % palette.length]);
    });
    // Red aviation beacons on the tallest roofs — the "distant traffic lights" of the skyline.
    const tall = all.filter((l) => l.h > 32);
    const bpos = new Float32Array(tall.length * 3);
    const bphase = new Float32Array(tall.length);
    tall.forEach((l, i) => {
      bpos.set([l.x, l.h + 1.2, l.z], i * 3);
      bphase[i] = r() * 6.28;
    });
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute("position", new THREE.BufferAttribute(bpos, 3));
    bgeo.setAttribute("phase", new THREE.BufferAttribute(bphase, 1));
    const bmat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute float phase; uniform float uTime; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          vA = smoothstep(0.55, 1.0, 0.5 + 0.5 * sin(uTime * 1.6 + phase));
          gl_PointSize = clamp(900.0 / -mv.z, 2.0, 14.0); }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(1.0, 0.42, 0.45, (0.5 - d) * 2.0 * (0.25 + 0.75 * vA)); }`,
    });
    return { mesh: m, signs: sm, beacons: new THREE.Points(bgeo, bmat) };
  }, [k, tier]);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      signs.geometry.dispose();
      (signs.material as THREE.Material).dispose();
      beacons.geometry.dispose();
      (beacons.material as THREE.Material).dispose();
    },
    [mesh, signs, beacons],
  );
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    (beacons.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    // Signs breathe very slightly (and dim in heavy haze).
    const sm = signs.material as THREE.MeshBasicMaterial;
    sm.opacity = (0.72 + Math.sin(t * 0.8) * 0.05 + live.level * 0.08) * (1 - live.haze * 0.25);
  });
  return (
    <group>
      <primitive object={mesh} />
      <primitive object={signs} />
      <primitive object={beacons} />
    </group>
  );
}
