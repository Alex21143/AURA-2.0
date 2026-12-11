"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { sharedGlow, mergeParts } from "@/components/world/places/shared";

/**
 * Small moments that make the world feel inhabited. Each one is rare or slow on purpose:
 * a train crossing the viaduct about once a minute, boats drifting, a traffic light cycling,
 * a cat that sometimes visits the rooftop. Nothing loops in a way that demands attention.
 */

const VIADUCT_Z = -122;
const VIADUCT_Y = 9;

export function Viaduct() {
  const live = useEnv();
  const { structure, mat } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(312, 1.3, 5.4).translate(-94, VIADUCT_Y, VIADUCT_Z), new THREE.BoxGeometry(312, 0.7, 0.2).translate(-94, VIADUCT_Y + 1, VIADUCT_Z - 2.6), new THREE.BoxGeometry(312, 0.7, 0.2).translate(-94, VIADUCT_Y + 1, VIADUCT_Z + 2.6)];
    for (let x = -246; x <= 60; x += 13) {
      if (Math.abs(x) < 7.5) continue; // keep the street clear
      parts.push(new THREE.BoxGeometry(1.4, VIADUCT_Y, 3.6).translate(x, VIADUCT_Y / 2 - 0.6, VIADUCT_Z));
    }
    parts.push(new THREE.BoxGeometry(1.2, VIADUCT_Y, 3.6).translate(-7.8, VIADUCT_Y / 2 - 0.6, VIADUCT_Z), new THREE.BoxGeometry(1.2, VIADUCT_Y, 3.6).translate(7.8, VIADUCT_Y / 2 - 0.6, VIADUCT_Z));
    return { structure: mergeParts(parts.map((p) => p.toNonIndexed())), mat: new THREE.MeshLambertMaterial({ color: "#24204f" }) };
  }, []);
  useEffect(() => () => (structure.dispose(), mat.dispose()), [structure, mat]);
  useFrame(() => mat.color.copy(live.facade).multiplyScalar(0.95));
  return (
    <group>
      <mesh geometry={structure} material={mat} />
      <Train />
    </group>
  );
}

function Train() {
  const live = useEnv();
  const group = useRef<THREE.Group>(null);
  const { body, windows, mats } = useMemo(() => {
    const cars: THREE.BufferGeometry[] = [];
    const wins: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const x = -i * 17;
      cars.push(new THREE.BoxGeometry(16.2, 3, 3.2).translate(x, 0, 0));
      for (const side of [-1.62, 1.62]) wins.push(new THREE.PlaneGeometry(14.5, 0.9).rotateY(side > 0 ? 0 : Math.PI).translate(x, 0.35, side));
    }
    return {
      body: mergeParts(cars.map((c) => c.toNonIndexed())),
      windows: mergeParts(wins),
      mats: { body: new THREE.MeshLambertMaterial({ color: "#3c3a78" }), win: new THREE.MeshBasicMaterial({ color: "#ffe2b0", toneMapped: false }) },
    };
  }, []);
  useEffect(() => () => (body.dispose(), windows.dispose(), mats.body.dispose(), mats.win.dispose()), [body, windows, mats]);
  useFrame((state) => {
    // One crossing every 70 s: 20 s on screen at ~21 u/s, then the track rests.
    const cycle = (state.clock.elapsedTime + 18) % 70;
    const g = group.current;
    if (!g) return;
    g.visible = cycle < 22;
    g.position.set(-330 + cycle * 21, VIADUCT_Y + 2.3, VIADUCT_Z);
    mats.win.color.set("#ffe2b0").lerp(live.windowColor, 0.35);
    mats.body.color.copy(live.facade).multiplyScalar(1.6);
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={body} material={mats.body} />
      <mesh geometry={windows} material={mats.win} />
    </group>
  );
}

/** A pedestrian crossing with a softly cycling traffic light (muted teal → amber → rose). */
export function TrafficLight() {
  const lamps = useRef<THREE.Mesh[]>([]);
  const glow = useRef<THREE.Sprite>(null);
  const { pole, stripes, mats } = useMemo(() => {
    const pole = mergeParts([new THREE.CylinderGeometry(0.07, 0.09, 5.6, 8).translate(5.4, 2.8, -66), new THREE.BoxGeometry(3.2, 0.08, 0.08).translate(3.85, 5.5, -66), new THREE.BoxGeometry(0.42, 1.15, 0.36).translate(2.4, 5.1, -66)].map((g) => g.toNonIndexed()));
    const stripeParts: THREE.BufferGeometry[] = [];
    for (let x = -3.6; x <= 3.6; x += 1.2) stripeParts.push(new THREE.PlaneGeometry(0.6, 3).rotateX(-Math.PI / 2).translate(x, 0.014, -63));
    return {
      pole,
      stripes: mergeParts(stripeParts),
      mats: { pole: new THREE.MeshLambertMaterial({ color: "#16123a" }), stripe: new THREE.MeshBasicMaterial({ color: "#c9c3f0", transparent: true, opacity: 0.18 }) },
    };
  }, []);
  const colors = useMemo(() => ["#7fe3c9", "#ffd08a", "#ff8fa6"].map((c) => new THREE.Color(c)), []);
  const off = useMemo(() => new THREE.Color("#2a2550"), []);
  useEffect(() => () => (pole.dispose(), stripes.dispose(), mats.pole.dispose(), mats.stripe.dispose()), [pole, stripes, mats]);
  useFrame((state) => {
    const t = state.clock.elapsedTime % 30;
    const active = t < 16 ? 0 : t < 19 ? 1 : 2;
    lamps.current.forEach((m, i) => (m.material as THREE.MeshBasicMaterial).color.copy(i === active ? colors[i] : off));
    if (glow.current) {
      glow.current.position.y = 5.47 - active * 0.33;
      (glow.current.material as THREE.SpriteMaterial).color.copy(colors[active]);
    }
  });
  return (
    <group>
      <mesh geometry={pole} material={mats.pole} />
      <mesh geometry={stripes} material={mats.stripe} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => void (m && (lamps.current[i] = m))} position={[2.4, 5.47 - i * 0.33, -65.8]}>
          <circleGeometry args={[0.12, 12]} />
          <meshBasicMaterial toneMapped={false} />
        </mesh>
      ))}
      <sprite ref={glow} position={[2.4, 5.47, -65.7]} scale={[1.4, 1.4, 1]}>
        <spriteMaterial map={sharedGlow()} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.5} />
      </sprite>
    </group>
  );
}

/** A bicycle resting against a street lamp. */
export function Bicycle() {
  const { geo, mat } = useMemo(() => {
    const tube = (a: THREE.Vector3, b: THREE.Vector3, r = 0.025) => {
      const len = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(r, r, len, 5);
      g.translate(0, len / 2, 0);
      g.applyMatrix4(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 0, 1)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
      g.translate(a.x, a.y, a.z);
      return g.toNonIndexed();
    };
    const v = (x: number, y: number) => new THREE.Vector3(0, y, x);
    const rear = v(-0.52, 0.34);
    const front = v(0.52, 0.34);
    const seat = v(-0.18, 0.86);
    const bb = v(0, 0.36);
    const head = v(0.38, 0.84);
    const parts = [
      new THREE.TorusGeometry(0.33, 0.022, 6, 24).rotateY(Math.PI / 2).translate(0, rear.y, rear.z).toNonIndexed(),
      new THREE.TorusGeometry(0.33, 0.022, 6, 24).rotateY(Math.PI / 2).translate(0, front.y, front.z).toNonIndexed(),
      tube(rear, bb),
      tube(rear, seat),
      tube(seat, bb),
      tube(seat, head),
      tube(bb, head),
      tube(head, front),
      tube(head, v(0.32, 1.0)),
      new THREE.BoxGeometry(0.42, 0.03, 0.05).translate(0, 1.0, 0.32).toNonIndexed(),
      new THREE.BoxGeometry(0.08, 0.04, 0.2).translate(0, 0.9, -0.18).toNonIndexed(),
      new THREE.BoxGeometry(0.3, 0.16, 0.22).translate(0, 0.86, 0.5).toNonIndexed(), // basket
    ];
    const geo = mergeParts(parts);
    geo.rotateZ(0.06); // leaning on the stand
    geo.translate(5.25, 0, -21.6);
    return { geo, mat: new THREE.MeshLambertMaterial({ color: "#8c7fd0" }) };
  }, []);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  return <mesh geometry={geo} material={mat} />;
}

/** Boats drifting far out on the moonlit sea, each with a small warm light. */
export function Boats({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const count = tier === "high" ? 4 : 2;
  const boats = useMemo(() => Array.from({ length: count }, (_, i) => ({ z: -250 - i * 55, x0: 70 + i * 60, speed: 0.6 + i * 0.25, phase: i * 2.1 })), [count]);
  const hull = useMemo(() => {
    const parts = [new THREE.BoxGeometry(5, 0.8, 1.7).toNonIndexed(), new THREE.BoxGeometry(1.8, 1.1, 1.3).translate(-0.6, 0.9, 0).toNonIndexed(), new THREE.CylinderGeometry(0.04, 0.04, 3.2, 4).translate(0.9, 2, 0).toNonIndexed()];
    return mergeParts(parts);
  }, []);
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ color: "#1a1840" }), []);
  const refs = useRef<THREE.Group[]>([]);
  useEffect(() => () => (hull.dispose(), mat.dispose()), [hull, mat]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    boats.forEach((b, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.set(b.x0 + ((t * b.speed + b.phase * 40) % 260), -0.25 + Math.sin(t * 0.9 + b.phase) * 0.12, b.z);
      g.rotation.z = Math.sin(t * 0.7 + b.phase) * 0.04;
      g.rotation.x = Math.sin(t * 0.55 + b.phase) * 0.03;
    });
    mat.color.copy(live.water).multiplyScalar(0.9);
  });
  return (
    <group>
      {boats.map((b, i) => (
        <group key={i} ref={(g) => void (g && (refs.current[i] = g))}>
          <mesh geometry={hull} material={mat} />
          <sprite position={[-0.6, 1.3, 0]} scale={[2.6, 2.6, 1]}>
            <spriteMaterial map={sharedGlow()} color="#ffc98a" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.75} />
          </sprite>
          <sprite position={[0.9, 3.6, 0]} scale={[1.2, 1.2, 1]}>
            <spriteMaterial map={sharedGlow()} color="#fff1d6" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.6} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/** A cat that sometimes comes to sit on the rooftop parapet, tail swaying, then wanders off. */
export function RooftopCat() {
  const group = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Mesh>(null);
  const { body, tailGeo, mat } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.22, 0);
    s.quadraticCurveTo(-0.3, 0.32, -0.12, 0.5); // back
    s.lineTo(-0.1, 0.62); // neck
    s.quadraticCurveTo(-0.2, 0.66, -0.17, 0.78); // head back
    s.lineTo(-0.16, 0.9); // ear
    s.lineTo(-0.08, 0.82);
    s.lineTo(0.0, 0.83);
    s.lineTo(0.06, 0.92); // ear
    s.lineTo(0.08, 0.78);
    s.quadraticCurveTo(0.1, 0.66, 0.0, 0.62);
    s.quadraticCurveTo(0.12, 0.42, 0.1, 0.12); // chest
    s.lineTo(0.16, 0);
    s.lineTo(-0.22, 0);
    const t = new THREE.Shape();
    t.moveTo(0, 0);
    t.quadraticCurveTo(0.08, -0.05, 0.12, 0.12);
    t.quadraticCurveTo(0.16, 0.34, 0.28, 0.4);
    t.lineTo(0.27, 0.44);
    t.quadraticCurveTo(0.1, 0.4, 0.07, 0.14);
    t.quadraticCurveTo(0.05, 0.03, -0.02, 0.04);
    return { body: new THREE.ShapeGeometry(s, 8), tailGeo: new THREE.ShapeGeometry(t, 8), mat: new THREE.MeshBasicMaterial({ color: "#0c0a22", transparent: true, side: THREE.DoubleSide }) };
  }, []);
  useEffect(() => () => (body.dispose(), tailGeo.dispose(), mat.dispose()), [body, tailGeo, mat]);
  useFrame((state) => {
    // Visits for ~26 s out of every 75 s, fading in and out.
    const c = (state.clock.elapsedTime + 30) % 75;
    const a = THREE.MathUtils.smoothstep(c, 0, 2.5) * (1 - THREE.MathUtils.smoothstep(c, 24, 26.5));
    mat.opacity = a;
    if (group.current) group.current.visible = a > 0.01;
    if (tail.current) tail.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.4) * 0.22;
  });
  // On the north parapet of the rooftop terrace, side-on to the view, looking out over the city.
  return (
    <group ref={group} position={[-19.2, 28.95, -190.2]} rotation={[0, Math.PI / 2 + 0.25, 0]} scale={1.15}>
      <mesh geometry={body} material={mat} />
      <mesh ref={tail} geometry={tailGeo} material={mat} position={[-0.2, 0.05, 0.01]} rotation={[0, Math.PI, 0]} />
    </group>
  );
}
