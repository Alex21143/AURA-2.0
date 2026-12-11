"use client";

import { type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { setWorldCursor, worldPointer } from "@/components/world/places/shared";
import type { PlaceId } from "@/lib/journey";
import { useWorld } from "@/store/world";

/** Distant places you can click to reveal a small destination label (with an option to go there). */
const LANDMARKS: Array<{ text: string; sub: string; place?: PlaceId; pos: [number, number, number]; r: number }> = [
  { text: "Moonlit Bridge", sub: "Lanterns over the canal", place: "bridge", pos: [0, 4, -156], r: 9 },
  { text: "Night train viaduct", sub: "A train crosses about once a minute", pos: [-60, 9, -122], r: 14 },
  { text: "Moonlit Ocean", sub: "A quiet shore under the moon", place: "ocean", pos: [70, 1, -240], r: 30 },
  { text: "Rooftop Overlook", sub: "The whole city, from above", place: "rooftop", pos: [-16, 22, -197], r: 11 },
  { text: "Music Garden", sub: "A floating island where the notes grow", place: "garden", pos: [70, 12, -300], r: 22 },
];

export function Landmarks() {
  const { mesh } = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), LANDMARKS.length);
    const o = new THREE.Object3D();
    LANDMARKS.forEach((l, i) => {
      o.position.set(...l.pos);
      o.scale.setScalar(l.r);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.computeBoundingSphere();
    return { mesh };
  }, []);
  useEffect(() => () => (mesh.geometry.dispose(), (mesh.material as THREE.Material).dispose()), [mesh]);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!worldPointer(e) || e.instanceId === undefined) return;
    // Landmarks are big; only count it when it's distant (you are not standing in it).
    if (e.distance < 12) return;
    e.stopPropagation();
    const l = LANDMARKS[e.instanceId];
    useWorld.getState().showLabel({ text: l.text, sub: l.sub, place: l.place, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY });
  };
  return <primitive object={mesh} onClick={onClick} onPointerOver={(e: ThreeEvent<PointerEvent>) => worldPointer(e) && e.distance > 12 && setWorldCursor(true)} onPointerOut={() => setWorldCursor(false)} />;
}
