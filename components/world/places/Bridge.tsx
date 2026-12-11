"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { setWorldCursor, sharedGlow, worldPointer, mergeParts } from "@/components/world/places/shared";

/** Arched pedestrian bridge (taikobashi) across the canal, x = 0, z −133 … −179. */
export const BRIDGE_Z0 = -133;
export const BRIDGE_Z1 = -179;
export const deckY = (z: number) => {
  const s = THREE.MathUtils.clamp((BRIDGE_Z0 - z) / (BRIDGE_Z0 - BRIDGE_Z1), 0, 1);
  return 0.15 + 4.2 * Math.sin(Math.PI * s);
};

/** Sweep a rectangular profile along the arch (deck and hand rails). */
function archBeam(x0: number, x1: number, thickness: number, lift: number, segments: number) {
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < segments; i++) {
    const za = BRIDGE_Z0 + ((BRIDGE_Z1 - BRIDGE_Z0) * i) / segments;
    const zb = BRIDGE_Z0 + ((BRIDGE_Z1 - BRIDGE_Z0) * (i + 1)) / segments;
    const ya = deckY(za) + lift;
    const yb = deckY(zb) + lift;
    const t = [x0, ya, za];
    const tb = [x0, yb, zb];
    const t1 = [x1, ya, za];
    const t1b = [x1, yb, zb];
    const b = [x0, ya - thickness, za];
    const bb = [x0, yb - thickness, zb];
    const b1 = [x1, ya - thickness, za];
    const b1b = [x1, yb - thickness, zb];
    quad(t, t1, t1b, tb); // top
    quad(b, bb, b1b, b1); // underside
    quad(t, tb, bb, b); // left
    quad(t1, b1, b1b, t1b); // right
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function Bridge({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const { deck, rail, piers, mats } = useMemo(() => {
    const seg = tier === "high" ? 40 : 22;
    const deck = archBeam(-2, 2, 0.45, 0, seg);
    const rails = [archBeam(-2.02, -1.84, 0.14, 1.05, seg), archBeam(1.84, 2.02, 0.14, 1.05, seg), archBeam(-2.05, -1.8, 0.1, 0.5, seg), archBeam(1.8, 2.05, 0.1, 0.5, seg)];
    const posts: THREE.BufferGeometry[] = [];
    for (let z = BRIDGE_Z0 - 0.4; z > BRIDGE_Z1 + 0.3; z -= 2.2)
      for (const x of [-1.93, 1.93]) posts.push(new THREE.BoxGeometry(0.16, 1.1, 0.16).translate(x, deckY(z) + 0.5, z));
    const rail = mergeParts([...rails, ...posts.map((p) => p.toNonIndexed())]);
    const piers = mergeParts(
      [-142, -149.5, -162.5, -170].flatMap((z) => [-1.4, 1.4].map((x) => new THREE.CylinderGeometry(0.32, 0.4, deckY(z) + 1.2, 10).translate(x, (deckY(z) + 1.2) / 2 - 1.3, z))),
    );
    const mats = {
      deck: new THREE.MeshLambertMaterial({ color: "#4b3a63" }),
      rail: new THREE.MeshLambertMaterial({ color: "#8a4a62" }), // muted vermilion lacquer
      pier: new THREE.MeshLambertMaterial({ color: "#2b2558" }),
    };
    return { deck, rail, piers, mats };
  }, [tier]);
  useEffect(() => () => ([deck, rail, piers].forEach((g) => g.dispose()), Object.values(mats).forEach((m) => m.dispose())), [deck, rail, piers, mats]);
  useFrame(() => {
    mats.deck.color.set("#4b3a63").lerp(live.facade, 0.3);
    mats.rail.color.set("#8a4a62").lerp(live.lampColor, 0.06);
    mats.pier.color.copy(live.facade).multiplyScalar(1.1);
  });
  return (
    <group>
      <mesh geometry={deck} material={mats.deck} />
      <mesh geometry={rail} material={mats.rail} />
      <mesh geometry={piers} material={mats.pier} />
    </group>
  );
}

/* ── Lanterns: on the bridge rails and stone tōrō along the shore walk ─────────────────── */

interface Lantern {
  pos: THREE.Vector3;
  hanging: boolean;
  phase: number;
}

export function lanternPositions(): Lantern[] {
  const out: Lantern[] = [];
  for (let i = 0; i < 7; i++) {
    const z = BRIDGE_Z0 - 3.2 - i * 6.6;
    for (const x of [-2.25, 2.25]) out.push({ pos: new THREE.Vector3(x, deckY(z) + 1.45, z), hanging: true, phase: i * 1.7 + x });
  }
  for (const [x, z] of [[-3.4, -131], [3.4, -131], [4, -183.2], [11, -183.4], [18, -183.6], [25, -184], [-3.2, -181.5]] as const)
    out.push({ pos: new THREE.Vector3(x, 1.15, z), hanging: false, phase: x * 0.7 });
  return out;
}

export function Lanterns() {
  const live = useEnv();
  const list = useMemo(() => lanternPositions(), []);
  const pulse = useRef(new Float32Array(list.length));
  const hovered = useRef(-1);
  const { bodies, glow, stones, stoneMat } = useMemo(() => {
    const bodyGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10);
    const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), list.length);
    bodies.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(list.length * 3), 3));
    g.setAttribute("intensity", new THREE.BufferAttribute(new Float32Array(list.length), 1));
    const glowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { map: { value: sharedGlow() }, color: { value: new THREE.Color("#ffcf9a") } },
      vertexShader: `attribute float intensity; varying float vI;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; vI = intensity; gl_PointSize = clamp((260.0 + intensity * 180.0) / -mv.z, 2.0, 160.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; varying float vI; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color, t.a * (0.32 + vI * 0.45)); }`,
    });
    const glow = new THREE.Points(g, glowMat);
    glow.frustumCulled = false;
    // Stone tōrō bodies for the ground lanterns.
    const parts: THREE.BufferGeometry[] = [];
    list.forEach((l) => {
      if (l.hanging) {
        parts.push(new THREE.BoxGeometry(0.06, 0.45, 0.06).translate(l.pos.x * 0.88, l.pos.y + 0.12, l.pos.z)); // arm post
        parts.push(new THREE.BoxGeometry(Math.abs(l.pos.x) * 0.14 + 0.1, 0.05, 0.05).translate(l.pos.x * 0.94, l.pos.y + 0.34, l.pos.z));
        return;
      }
      parts.push(new THREE.BoxGeometry(0.7, 0.25, 0.7).translate(l.pos.x, 0.12, l.pos.z));
      parts.push(new THREE.CylinderGeometry(0.13, 0.16, 0.6, 8).translate(l.pos.x, 0.55, l.pos.z));
      parts.push(new THREE.ConeGeometry(0.6, 0.38, 4).rotateY(Math.PI / 4).translate(l.pos.x, 1.56, l.pos.z));
    });
    const stones = mergeParts(parts.map((p) => p.toNonIndexed()));
    return { bodies, glow, stones, stoneMat: new THREE.MeshLambertMaterial({ color: "#3e3a6e" }) };
  }, [list]);
  useEffect(
    () => () => {
      bodies.geometry.dispose();
      (bodies.material as THREE.Material).dispose();
      glow.geometry.dispose();
      (glow.material as THREE.Material).dispose();
      stones.dispose();
      stoneMat.dispose();
      setWorldCursor(false);
    },
    [bodies, glow, stones, stoneMat],
  );

  const o = useMemo(() => new THREE.Object3D(), []);
  const c = useMemo(() => new THREE.Color(), []);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const gpos = glow.geometry.attributes.position as THREE.BufferAttribute;
    const gint = glow.geometry.attributes.intensity as THREE.BufferAttribute;
    (glow.material as THREE.ShaderMaterial).uniforms.color.value.copy(live.lampColor).lerp(c.set("#ffc58a"), 0.6);
    list.forEach((l, i) => {
      pulse.current[i] = Math.max(0, pulse.current[i] - dt * 0.45);
      // Hanging lanterns swing in the shared wind; a clicked one swings a little more.
      const swing = l.hanging ? Math.sin(t * (1.1 + live.gust * 0.6) + l.phase) * (0.05 + live.wind.x * 0.03 + pulse.current[i] * 0.12) : 0;
      o.position.copy(l.pos);
      o.rotation.set(swing * 0.6, 0, swing);
      if (l.hanging) o.position.x += Math.sin(swing) * 0.25;
      o.scale.setScalar(l.hanging ? 1 : 0.8);
      o.updateMatrix();
      bodies.setMatrixAt(i, o.matrix);
      const flicker = 0.93 + Math.sin(t * 7.3 + l.phase * 3) * 0.035 + Math.sin(t * 2.1 + l.phase) * 0.03;
      const glowAmt = flicker + pulse.current[i] * 0.9 + (hovered.current === i ? 0.25 : 0) + live.level * 0.15;
      c.set("#ffb978").lerp(live.lampColor, 0.25).multiplyScalar(0.9 + glowAmt * 0.45);
      bodies.setColorAt(i, c);
      gpos.setXYZ(i, o.position.x, o.position.y, o.position.z);
      gint.setX(i, glowAmt);
    });
    bodies.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    gpos.needsUpdate = true;
    gint.needsUpdate = true;
    stoneMat.color.set("#3e3a6e").lerp(live.facade, 0.4).multiplyScalar(1.25);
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
    pulse.current[e.instanceId] = 1; // a warm bloom that fades over ~2s
  };
  return (
    <group>
      <primitive object={bodies} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick} />
      <primitive object={glow} />
      <mesh geometry={stones} material={stoneMat} />
    </group>
  );
}
