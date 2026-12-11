"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { WORLD_UNIFORMS, rng, mergeParts } from "@/components/world/places/shared";

/** Cherry trees placed through the world; canopies sway with the shared wind (one instanced draw). */
export const TREE_SPOTS: Array<[number, number, number, number]> = [
  // x, ground y, z, scale
  [-7.5, 0, -129.5, 1.1],
  [7.6, 0, -130.5, 1],
  [-6.5, 0, -183.5, 1],
  [9, 0, -180.2, 0.9],
  [17.5, 0, -180.4, 1.05],
  [-14, 0, -186, 0.95],
  [7.4, 0, -8, 0.85],
  [-7.6, 0, -30, 0.8],
  [62, 14, -294, 1.15],
  [79, 14, -309, 1],
  [66, 14, -312, 0.8],
];

export function CherryTrees({ tier }: { tier: "high" | "low" }) {
  const live = useEnv();
  const { trunks, canopy, trunkMat, blossomMat } = useMemo(() => {
    const r = rng(404);
    const parts: THREE.BufferGeometry[] = [];
    const blobs: Array<[number, number, number, number]> = [];
    for (const [x, y, z, s] of TREE_SPOTS) {
      parts.push(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 2.6 * s, 6).translate(x, y + 1.3 * s, z).toNonIndexed());
      const lean = (r() - 0.5) * 0.5;
      parts.push(new THREE.CylinderGeometry(0.07 * s, 0.12 * s, 1.6 * s, 5).rotateZ(0.7 + lean).translate(x - 0.5 * s, y + 2.7 * s, z).toNonIndexed());
      parts.push(new THREE.CylinderGeometry(0.07 * s, 0.12 * s, 1.5 * s, 5).rotateZ(-0.7 + lean).translate(x + 0.5 * s, y + 2.6 * s, z).toNonIndexed());
      // Many small clusters read as blossom; a few big ones read as a blob.
      const n = tier === "high" ? 22 : 11;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2;
        const rad = Math.sqrt(r()) * 1.7 * s;
        const yy = y + (2.7 + r() * 1.5 - (rad / s) * 0.25) * s;
        blobs.push([x + Math.cos(a) * rad, yy, z + Math.sin(a) * rad, (0.35 + r() * 0.35) * s]);
      }
    }
    const trunks = mergeParts(parts);
    const blossomMat = new THREE.MeshLambertMaterial({ color: "#e6a8c8", emissive: new THREE.Color("#5a2a4e"), flatShading: true, transparent: true, opacity: 0.92 });
    blossomMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = WORLD_UNIFORMS.uTime;
      shader.uniforms.uWind = WORLD_UNIFORMS.uWind;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime; uniform vec2 uWind;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 iw = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z);
          float sway = sin(uTime * 1.3 + iw.x * 0.4 + iw.z * 0.3) * (0.06 + length(uWind) * 0.05);
          transformed.x += sway * (1.0 + position.y);
          transformed.z += sway * 0.5 * uWind.y;`,
        );
    };
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const canopy = new THREE.InstancedMesh(geo, blossomMat, blobs.length);
    const o = new THREE.Object3D();
    blobs.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z);
      o.scale.set(s, s * 0.78, s);
      o.rotation.set(r(), r() * 6, r());
      o.updateMatrix();
      canopy.setMatrixAt(i, o.matrix);
    });
    canopy.computeBoundingSphere();
    return { trunks, canopy, trunkMat: new THREE.MeshLambertMaterial({ color: "#2a1e3a" }), blossomMat };
  }, [tier]);
  useEffect(() => () => (trunks.dispose(), canopy.geometry.dispose(), trunkMat.dispose(), blossomMat.dispose()), [trunks, canopy, trunkMat, blossomMat]);
  useFrame(() => {
    blossomMat.color.set("#e6a8c8").lerp(live.particleColor, 0.15);
    blossomMat.emissive.set("#4a2244").lerp(live.lampColor, 0.08);
  });
  return (
    <group>
      <mesh geometry={trunks} material={trunkMat} />
      <primitive object={canopy} />
    </group>
  );
}
