"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { ISLAND } from "@/components/world/places/Garden";
import { noteAtlas, rng, setWorldCursor, worldPointer } from "@/components/world/places/shared";
import { usePlayer } from "@/store/player";

interface Note {
  home: THREE.Vector3;
  phase: number;
  cell: number;
  /** "near" notes drift up beside the camera while music plays. */
  near: boolean;
}

const BURST = 28;

/**
 * Floating music notes: a cloud of them in the garden, a few drifting over the canal by the bridge,
 * and — only while music is playing — a handful rising gently near you. Hover makes a note glow;
 * clicking one releases a small burst of light. Rendered as one Points draw (+1 for bursts).
 */
export function FloatingNotes({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const notes = useMemo<Note[]>(() => {
    const r = rng(88);
    const list: Note[] = [];
    const garden = tier === "high" ? 40 : 18;
    for (let i = 0; i < garden; i++) {
      const a = r() * Math.PI * 2;
      const rad = 3 + r() * (ISLAND.r - 2);
      list.push({ home: new THREE.Vector3(ISLAND.x + Math.cos(a) * rad, ISLAND.y + 2 + r() * 7, ISLAND.z + Math.sin(a) * rad), phase: r() * 6.28, cell: Math.floor(r() * 4), near: false });
    }
    for (let i = 0; i < (tier === "high" ? 12 : 6); i++) list.push({ home: new THREE.Vector3(-6 + r() * 30, 3 + r() * 5, -140 - r() * 32), phase: r() * 6.28, cell: Math.floor(r() * 4), near: false });
    for (let i = 0; i < 6; i++) list.push({ home: new THREE.Vector3(1.6 + r() * 1.2, -1 + r() * 0.5, -3.5 - r() * 1.5), phase: i / 6, cell: i % 4, near: true });
    return list;
  }, [tier]);
  const hovered = useRef(-1);
  const glowT = useRef(new Float32Array(notes.length));
  const burst = useRef({ origin: new THREE.Vector3(), age: 99 });

  const { points, hits, burstPts } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(notes.length * 3), 3));
    g.setAttribute("cell", new THREE.BufferAttribute(Float32Array.from(notes.map((n) => n.cell)), 1));
    g.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(notes.length), 1));
    g.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(notes.length), 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: noteAtlas() }, color: { value: new THREE.Color("#e8dcff") } },
      vertexShader: `attribute float cell; attribute float alpha; attribute float glow; varying float vCell; varying float vA; varying float vG;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; vCell = cell; vA = alpha; vG = glow;
          gl_PointSize = clamp((95.0 + glow * 40.0) / -mv.z, 0.0, 90.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; varying float vCell; varying float vA; varying float vG;
        void main(){ vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y); vec2 cellUv = (uv + vec2(mod(vCell, 2.0), floor(vCell / 2.0))) * 0.5;
          float a = texture2D(map, vec2(cellUv.x, 1.0 - cellUv.y)).a;
          float halo = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vG * 0.35;
          float o = (a + halo) * vA; if (o < 0.02) discard;
          gl_FragColor = vec4(color * (1.0 + vG * 0.6), o); }`,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    // Invisible hit targets (Points can't be raycast precisely).
    const hits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), notes.length);
    hits.frustumCulled = false;
    const bg = new THREE.BufferGeometry();
    const dirs = new Float32Array(BURST * 3);
    const r = rng(5);
    for (let i = 0; i < BURST; i++) dirs.set(new THREE.Vector3(r() - 0.5, r() - 0.3, r() - 0.5).normalize().toArray(), i * 3);
    bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BURST * 3), 3));
    bg.setAttribute("dir", new THREE.BufferAttribute(dirs, 3));
    const bm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { origin: { value: new THREE.Vector3() }, age: { value: 99 }, color: { value: new THREE.Color("#f0e6ff") } },
      vertexShader: `attribute vec3 dir; uniform vec3 origin; uniform float age; varying float vA;
        void main(){ vec3 p = origin + dir * (1.0 - exp(-age * 3.0)) * 1.6 + vec3(0.0, age * 0.4, 0.0); vec4 mv = modelViewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mv; vA = clamp(1.0 - age / 1.2, 0.0, 1.0); gl_PointSize = clamp(26.0 / -mv.z, 1.0, 12.0); }`,
      fragmentShader: `uniform vec3 color; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(color, (0.5 - d) * 2.0 * vA); }`,
    });
    const burstPts = new THREE.Points(bg, bm);
    burstPts.frustumCulled = false;
    return { points, hits, burstPts };
  }, [notes]);
  useEffect(
    () => () => {
      [points, burstPts].forEach((p) => (p.geometry.dispose(), (p.material as THREE.Material).dispose()));
      hits.geometry.dispose();
      (hits.material as THREE.Material).dispose();
      setWorldCursor(false);
    },
    [points, hits, burstPts],
  );

  const o = useMemo(() => new THREE.Object3D(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(), []);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const nearAmt = useRef(0);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const cam = state.camera;
    cam.matrixWorld.extractBasis(right, up, fwd);
    nearAmt.current += ((usePlayer.getState().playing ? 1 : 0) - nearAmt.current) * Math.min(1, dt * 0.8);
    const pos = points.geometry.attributes.position as THREE.BufferAttribute;
    const alpha = points.geometry.attributes.alpha as THREE.BufferAttribute;
    const glow = points.geometry.attributes.glow as THREE.BufferAttribute;
    notes.forEach((n, i) => {
      let x: number;
      let y: number;
      let z: number;
      let a: number;
      if (n.near) {
        // Rise beside the view (lower right), fade in and out, repeat — only while music plays.
        const cyc = (t * 0.12 + n.phase) % 1;
        const local = new THREE.Vector3(n.home.x + Math.sin(t * 0.6 + i) * 0.25, n.home.y + cyc * 2.6, n.home.z);
        const w = cam.position.clone().addScaledVector(right, local.x).addScaledVector(up, local.y).addScaledVector(fwd, -local.z);
        x = w.x;
        y = w.y;
        z = w.z;
        a = Math.sin(cyc * Math.PI) * 0.75 * nearAmt.current;
      } else {
        x = n.home.x + Math.sin(t * 0.25 + n.phase) * 0.8 + live.windOffset.x * 0.02;
        y = n.home.y + Math.sin(t * 0.5 + n.phase * 2) * 0.45;
        z = n.home.z + Math.cos(t * 0.21 + n.phase) * 0.8;
        a = 0.8;
      }
      glowT.current[i] = Math.max(hovered.current === i ? 1 : 0, glowT.current[i] - dt * 1.5);
      pos.setXYZ(i, x, y, z);
      alpha.setX(i, a);
      glow.setX(i, glowT.current[i] + live.level * 0.4);
      o.position.set(x, y, z);
      o.scale.setScalar(a > 0.05 ? 1 : 0.0001);
      o.updateMatrix();
      hits.setMatrixAt(i, o.matrix);
    });
    pos.needsUpdate = true;
    alpha.needsUpdate = true;
    glow.needsUpdate = true;
    hits.instanceMatrix.needsUpdate = true;
    hits.computeBoundingSphere();
    burst.current.age += dt;
    const bm = burstPts.material as THREE.ShaderMaterial;
    bm.uniforms.age.value = burst.current.age;
    bm.uniforms.origin.value.copy(burst.current.origin);
    burstPts.visible = burst.current.age < 1.3;
    (points.material as THREE.ShaderMaterial).uniforms.color.value.set("#e8dcff").lerp(live.particleColor, 0.3);
  });

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    if (!worldPointer(e) || e.instanceId === undefined) return;
    hovered.current = e.instanceId;
    setWorldCursor(true);
  };
  const onOut = () => {
    hovered.current = -1;
    setWorldCursor(false);
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!worldPointer(e) || e.instanceId === undefined) return;
    e.stopPropagation();
    const p = points.geometry.attributes.position as THREE.BufferAttribute;
    burst.current.origin.set(p.getX(e.instanceId), p.getY(e.instanceId), p.getZ(e.instanceId));
    burst.current.age = 0;
    glowT.current[e.instanceId] = 1.6;
  };
  return (
    <group>
      <primitive object={points} />
      <primitive object={hits} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick} />
      <primitive object={burstPts} />
    </group>
  );
}
