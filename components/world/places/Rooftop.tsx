"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { districtMaterial, sharedGlow, mergeParts } from "@/components/world/places/shared";

/** The overlook: a tower on the south shore with a cosy terrace (bench, plants, a lamp, string lights). */
export const ROOF = { x0: -24, x1: -8, z0: -205, z1: -189, y: 28 };

export function Rooftop() {
  const live = useEnv();
  const { tower, props, propMat, floor, floorMat, bulbs, wires, wireMat } = useMemo(() => {
    const cx = (ROOF.x0 + ROOF.x1) / 2;
    const cz = (ROOF.z0 + ROOF.z1) / 2;
    const w = ROOF.x1 - ROOF.x0;
    const d = ROOF.z1 - ROOF.z0;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array([0.37]), 1));
    const tower = new THREE.InstancedMesh(geo, districtMaterial(), 1);
    tower.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(cx, ROOF.y / 2, cz), new THREE.Quaternion(), new THREE.Vector3(w, ROOF.y, d)));
    const floor = new THREE.BoxGeometry(w, 0.2, d).translate(cx, ROOF.y + 0.1, cz);
    const B = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, ROOF.y + 0.2 + y, z).toNonIndexed();
    const parts = [
      // parapet
      B(w, 0.9, 0.3, cx, 0.45, ROOF.z1 - 0.15),
      B(w, 0.9, 0.3, cx, 0.45, ROOF.z0 + 0.15),
      B(0.3, 0.9, d, ROOF.x0 + 0.15, 0.45, cz),
      B(0.3, 0.9, d, ROOF.x1 - 0.15, 0.45, cz),
      // bench facing the city
      B(2.2, 0.08, 0.6, -12.6, 0.45, -195.2),
      B(2.2, 0.55, 0.08, -12.6, 0.75, -195.5),
      B(0.08, 0.45, 0.5, -13.6, 0.22, -195.2),
      B(0.08, 0.45, 0.5, -11.6, 0.22, -195.2),
      // little table + lamp
      B(0.7, 0.06, 0.7, -20, 0.7, -194),
      B(0.08, 0.7, 0.08, -20, 0.35, -194),
      B(0.06, 0.5, 0.06, -20.1, 0.98, -194.1),
      // door hut + water tank on legs
      B(2.6, 2.4, 2.4, -10.2, 1.2, -202.6),
      ...[[-22.6, -203.4], [-21, -203.4], [-22.6, -201.8], [-21, -201.8]].map(([x, z]) => B(0.12, 1.6, 0.12, x, 0.8, z)),
      new THREE.CylinderGeometry(1.15, 1.15, 1.6, 14).translate(-21.8, ROOF.y + 2.6, -202.6).toNonIndexed(),
      // plant pots
      ...[[-23, -190.2], [-9, -190.2], [-23, -198], [-16, -204]].map(([x, z]) => B(0.6, 0.5, 0.6, x, 0.25, z)),
    ];
    const plants = [[-23, -190.2], [-9, -190.2], [-23, -198], [-16, -204]].map(([x, z], i) => new THREE.IcosahedronGeometry(0.5 + (i % 2) * 0.15, 0).scale(1, 1.2, 1).translate(x, ROOF.y + 1.05, z).toNonIndexed());
    const props = mergeParts([...parts, ...plants]);
    // String lights zig-zagging between the parapet corners.
    const anchors: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(-23.6, ROOF.y + 2.4, -189.6), new THREE.Vector3(-8.4, ROOF.y + 2.4, -197)],
      [new THREE.Vector3(-8.4, ROOF.y + 2.4, -197), new THREE.Vector3(-23.6, ROOF.y + 2.4, -204.4)],
      [new THREE.Vector3(-23.6, ROOF.y + 2.4, -189.6), new THREE.Vector3(-8.4, ROOF.y + 2.4, -189.6)],
    ];
    const bulbPos: number[] = [];
    const wirePos: number[] = [];
    for (const [a, b] of anchors) {
      const n = 14;
      let prev: THREE.Vector3 | null = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(Math.PI * t) * 0.7;
        if (prev) wirePos.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        if (i > 0 && i < n) bulbPos.push(p.x, p.y - 0.08, p.z);
        prev = p;
      }
    }
    const bulbGeo = new THREE.BufferGeometry();
    bulbGeo.setAttribute("position", new THREE.Float32BufferAttribute(bulbPos, 3));
    const bulbs = new THREE.Points(
      bulbGeo,
      new THREE.PointsMaterial({ map: sharedGlow(), color: "#ffd59e", size: 0.9, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    const wires = new THREE.BufferGeometry();
    wires.setAttribute("position", new THREE.Float32BufferAttribute(wirePos, 3));
    return {
      tower,
      props,
      propMat: new THREE.MeshLambertMaterial({ color: "#3b3570" }),
      floor,
      floorMat: new THREE.MeshLambertMaterial({ color: "#2f2a63" }),
      bulbs,
      wires,
      wireMat: new THREE.LineBasicMaterial({ color: "#14112e" }),
    };
  }, []);
  useEffect(
    () => () => {
      tower.geometry.dispose();
      (tower.material as THREE.Material).dispose();
      [props, floor, wires, bulbs.geometry].forEach((g) => g.dispose());
      [propMat, floorMat, wireMat, bulbs.material as THREE.Material].forEach((m) => m.dispose());
    },
    [tower, props, propMat, floor, floorMat, bulbs, wires, wireMat],
  );
  useFrame((state) => {
    propMat.color.copy(live.facade).multiplyScalar(1.5).lerp(live.lampColor, 0.05);
    floorMat.color.copy(live.facade).multiplyScalar(1.2);
    const bm = bulbs.material as THREE.PointsMaterial;
    bm.opacity = 0.8 + Math.sin(state.clock.elapsedTime * 0.9) * 0.06 + live.level * 0.1;
  });
  return (
    <group>
      <primitive object={tower} />
      <mesh geometry={floor} material={floorMat} />
      <mesh geometry={props} material={propMat} />
      <lineSegments geometry={wires} material={wireMat} />
      <primitive object={bulbs} />
      <sprite position={[-20.1, ROOF.y + 1.55, -194.1]} scale={[2.4, 2.4, 1]}>
        <spriteMaterial map={sharedGlow()} color="#ffcf96" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.85} />
      </sprite>
    </group>
  );
}
