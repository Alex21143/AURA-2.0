"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { WORLD_UNIFORMS, rng, sharedGlow, mergeParts } from "@/components/world/places/shared";
import { audioBands, analysisState } from "@/lib/audioAnalysis";

/** The dreamy music garden: a floating island over the sea, reached by glowing stepping stones. */
export const ISLAND = { x: 70, y: 14, z: -300, r: 22 };

const flowerVertex = /* glsl */ `
attribute vec3 aColor; attribute float aPhase;
uniform float uTime; uniform float uLevel;
varying vec3 vColor; varying float vGlow;
void main() {
  vec3 p = position * (1.0 + 0.08 * sin(uTime * 1.2 + aPhase) + uLevel * 0.18);
  vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
  world.y += sin(uTime * 0.8 + aPhase) * 0.05;
  vColor = aColor;
  vGlow = 0.75 + 0.25 * sin(uTime * 0.9 + aPhase * 2.0) + uLevel * 0.5;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const flowerFragment = /* glsl */ `varying vec3 vColor; varying float vGlow; void main(){ gl_FragColor = vec4(vColor * vGlow, 1.0); }`;

export function Garden({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const crystals = useRef<THREE.Group>(null);
  const data = useMemo(() => {
    const r = rng(2024);
    // Island: a gently domed top and a rocky inverted cone underneath.
    const top = new THREE.CircleGeometry(ISLAND.r, 48, 0, Math.PI * 2);
    top.rotateX(-Math.PI / 2);
    const tp = top.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i);
      const z = tp.getZ(i);
      const d = Math.hypot(x, z) / ISLAND.r;
      tp.setY(i, (1 - d * d) * 0.9 + Math.sin(x * 0.5) * Math.cos(z * 0.4) * 0.15);
    }
    top.computeVertexNormals();
    top.translate(ISLAND.x, ISLAND.y, ISLAND.z);
    const under = new THREE.ConeGeometry(ISLAND.r, 9, 28, 4, true);
    under.rotateX(Math.PI);
    const up = under.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < up.count; i++) {
      const k = 1 + (r() - 0.5) * 0.12;
      up.setXYZ(i, up.getX(i) * k, up.getY(i), up.getZ(i) * k);
    }
    under.computeVertexNormals();
    under.translate(ISLAND.x, ISLAND.y - 4.5, ISLAND.z);
    const islets = [[-31, -3, 12, 2.6], [29, 3, -16, 2.2], [-8, 6, 29, 1.8]].map(([dx, dy, dz, s]) =>
      mergeParts([new THREE.CylinderGeometry(s, s * 0.9, 0.5, 12), new THREE.ConeGeometry(s * 0.9, s * 1.4, 12).rotateX(Math.PI).translate(0, -s * 0.95, 0)]).translate(ISLAND.x + dx, ISLAND.y + dy, ISLAND.z + dz),
    );
    // Flowers: glowing bulbs on slim stems, avoiding the clearing in the middle.
    const n = tier === "high" ? 220 : 90;
    const bulbGeo = new THREE.IcosahedronGeometry(0.16, 1);
    const flowerMat = new THREE.ShaderMaterial({ vertexShader: flowerVertex, fragmentShader: flowerFragment, uniforms: { uTime: WORLD_UNIFORMS.uTime, uLevel: WORLD_UNIFORMS.uLevel } });
    const flowers = new THREE.InstancedMesh(bulbGeo, flowerMat, n);
    const colors = new Float32Array(n * 3);
    const phases = new Float32Array(n);
    const pal = ["#c7b2ff", "#a9c8ff", "#ffc2e0", "#e6d6ff", "#9fe3ff"].map((c) => new THREE.Color(c));
    const stemParts: THREE.BufferGeometry[] = [];
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      let x = 0;
      let z = 0;
      do {
        const a = r() * Math.PI * 2;
        const rad = Math.sqrt(r()) * (ISLAND.r - 1.5);
        x = Math.cos(a) * rad;
        z = Math.sin(a) * rad;
      } while (Math.hypot(x, z) < 5.5);
      const d = Math.hypot(x, z) / ISLAND.r;
      const ground = ISLAND.y + (1 - d * d) * 0.9;
      const h = 0.35 + r() * 0.8;
      o.position.set(ISLAND.x + x, ground + h, ISLAND.z + z);
      o.scale.setScalar(0.7 + r() * 0.8);
      o.updateMatrix();
      flowers.setMatrixAt(i, o.matrix);
      pal[i % pal.length].toArray(colors, i * 3);
      phases[i] = r() * 6.28;
      if (i % 2 === 0) stemParts.push(new THREE.CylinderGeometry(0.015, 0.02, h, 3).translate(ISLAND.x + x, ground + h / 2, ISLAND.z + z).toNonIndexed());
    }
    bulbGeo.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
    bulbGeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
    // Glowing arches along the dream path, and crystal pillars.
    const arches = mergeParts(
      [
        [-9, -6, 0.6],
        [-3, 3, 0.9],
        [5, 10, 1.3],
      ].map(([dx, dz, ry]) => new THREE.TorusGeometry(2.4, 0.09, 8, 40, Math.PI).rotateY(ry).translate(ISLAND.x + dx, ISLAND.y + 0.7, ISLAND.z + dz)),
    );
    // Stepping stones from the rooftop to the island.
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-12, 27.4, -207.5), new THREE.Vector3(6, 24.5, -228), new THREE.Vector3(28, 20, -252), new THREE.Vector3(ISLAND.x - 19, ISLAND.y + 0.9, ISLAND.z + 13)]);
    const stoneCount = 16;
    const stoneGeo = new THREE.CylinderGeometry(0.9, 0.7, 0.28, 10);
    const stoneMat = new THREE.MeshBasicMaterial({ color: "#b9a8ff", toneMapped: false, transparent: true, opacity: 0.85 });
    const stoneMesh = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
    const stonePts = Array.from({ length: stoneCount }, (_, i) => path.getPoint((i + 0.5) / stoneCount));
    // Visualizer ring (real analyser bands only).
    const barCount = 32;
    const barGeo = new THREE.BoxGeometry(0.22, 1, 0.22).translate(0, 0.5, 0);
    const barMat = new THREE.MeshBasicMaterial({ color: "#d9c9ff", toneMapped: false, transparent: true, opacity: 0.75 });
    const barMesh = new THREE.InstancedMesh(barGeo, barMat, barCount);
    const islandMat = new THREE.MeshLambertMaterial({ color: "#2e2a6e" });
    // Underside lit softly from below by the sea's moonlight so it never reads as a black hole.
    const rockMat = new THREE.MeshLambertMaterial({ color: "#4a4290", emissive: new THREE.Color("#241f5c"), flatShading: true });
    const archMat = new THREE.MeshBasicMaterial({ color: "#a8c6ff", toneMapped: false, transparent: true, opacity: 0.7 });
    const stems = mergeParts(stemParts);
    return { top, under, islets, flowers, flowerMat, arches, archMat, stoneMesh, stonePts, barMesh, barCount, islandMat, rockMat, stems, stemMat: new THREE.MeshBasicMaterial({ color: "#4f6a8a" }) };
  }, [tier]);
  useEffect(
    () => () => {
      [data.top, data.under, data.arches, data.stems, data.flowers.geometry, data.stoneMesh.geometry, data.barMesh.geometry, ...data.islets].forEach((g) => g.dispose());
      [data.flowerMat, data.archMat, data.islandMat, data.rockMat, data.stemMat, data.stoneMesh.material as THREE.Material, data.barMesh.material as THREE.Material].forEach((m) => m.dispose());
    },
    [data],
  );

  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    data.stonePts.forEach((p, i) => {
      o.position.set(p.x, p.y + Math.sin(t * 0.8 + i * 0.7) * 0.12, p.z);
      o.rotation.set(0, i, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      data.stoneMesh.setMatrixAt(i, o.matrix);
    });
    data.stoneMesh.instanceMatrix.needsUpdate = true;
    (data.stoneMesh.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(t * 1.1) * 0.08;
    // Visualizer: bars follow the real spectrum; with no real signal they rest low and still.
    const bands = audioBands();
    const signal = analysisState() === "live";
    for (let i = 0; i < data.barCount; i++) {
      const a = (i / data.barCount) * Math.PI * 2;
      const b = bands[Math.floor((Math.abs(Math.sin(a * 0.5)) * 7.99))] ?? 0;
      o.position.set(ISLAND.x + Math.cos(a) * 3.2, ISLAND.y + 0.85, ISLAND.z + Math.sin(a) * 3.2);
      o.rotation.set(0, -a, 0);
      o.scale.set(1, 0.15 + (signal ? b * 2.6 : 0), 1);
      o.updateMatrix();
      data.barMesh.setMatrixAt(i, o.matrix);
    }
    data.barMesh.instanceMatrix.needsUpdate = true;
    if (crystals.current) crystals.current.children.forEach((c, i) => ((c.rotation.y = t * 0.2 + i), (c.position.y = ISLAND.y + 3 + Math.sin(t * 0.6 + i) * 0.4)));
    data.islandMat.color.set("#2e2a6e").lerp(live.facade, 0.35).multiplyScalar(1.3);
    data.archMat.opacity = 0.55 + Math.sin(t * 0.7) * 0.1 + (signal ? bands[2] * 0.2 : 0);
  });
  return (
    <group>
      <mesh geometry={data.top} material={data.islandMat} />
      <mesh geometry={data.under} material={data.rockMat} />
      {data.islets.map((g, i) => (
        <mesh key={i} geometry={g} material={data.rockMat} />
      ))}
      <primitive object={data.flowers} />
      <mesh geometry={data.stems} material={data.stemMat} />
      <mesh geometry={data.arches} material={data.archMat} />
      <primitive object={data.stoneMesh} />
      <primitive object={data.barMesh} />
      <group ref={crystals}>
        {[
          [-8, 4],
          [9, -5],
          [3, 12],
          [-12, -10],
          [14, 6],
        ].map(([dx, dz], i) => (
          <mesh key={i} position={[ISLAND.x + dx, ISLAND.y + 3, ISLAND.z + dz]} scale={[0.5, 1.1, 0.5]}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={i % 2 ? "#c9b8ff" : "#a8d4ff"} transparent opacity={0.7} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <sprite position={[ISLAND.x, ISLAND.y + 1.4, ISLAND.z]} scale={[9, 9, 1]}>
        <spriteMaterial map={sharedGlow()} color="#c8b6ff" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.35} />
      </sprite>
    </group>
  );
}
