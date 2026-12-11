"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useEnv } from "@/components/world/env";
import { glowTexture, rng } from "@/components/world/textures";

/* ─────────────── Petals & leaves: instanced quads animated entirely on the GPU ─────────────── */

const flutterVertex = /* glsl */ `
attribute vec4 seed; // x,y,z spawn + w random
uniform float time; uniform vec2 drift; uniform vec3 origin; uniform float fall; uniform float size;
varying vec2 vUv; varying float vShade;
mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,-s, 0.,s,c); }
mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,s, 0.,1.,0., -s,0.,c); }
mat3 rotZ(float a){ float c=cos(a), s=sin(a); return mat3(c,-s,0., s,c,0., 0.,0.,1.); }
void main() {
  vUv = uv;
  float r = seed.w;
  float t = time * (0.6 + r * 0.6) + r * 40.0;
  // Fall through a 14-unit column around the camera; the shared wind carries everything the same way.
  float y = mod(seed.y - time * fall * (0.7 + r * 0.5), 14.0);
  vec3 p = vec3(seed.x, y, seed.z);
  p.x = mod(p.x + drift.x * (0.8 + r * 0.4) + 9.0, 18.0) - 9.0;
  p.z = mod(p.z + drift.y * (0.8 + r * 0.4) + 30.0, 36.0) - 30.0;
  p.x += sin(t * 1.3) * 0.35; // flutter
  p.z += cos(t * 0.9) * 0.2;
  vec3 local = position * size * (0.7 + r * 0.6);
  local = rotZ(t * 1.7) * rotY(t * 1.1 + r * 6.0) * rotX(t * 0.8) * local;
  vShade = 0.65 + 0.35 * abs(sin(t * 1.1));
  vec4 mv = modelViewMatrix * vec4(origin + p + local, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const flutterFragment = /* glsl */ `
uniform vec3 color; uniform float amount; uniform float kind; // 0 petal, 1 leaf
varying vec2 vUv; varying float vShade;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float d;
  if (kind < 0.5) {
    // petal: soft teardrop with a small notch at the tip
    d = length(vec2(q.x * 1.25, q.y * 0.9 + q.x * q.x * 0.3));
    d += smoothstep(0.12, 0.0, abs(q.x)) * smoothstep(0.55, 0.95, q.y) * 0.6;
  } else {
    // leaf: pointed ellipse with a midrib
    d = length(vec2(q.x * 1.9, q.y)) + abs(q.y) * 0.2;
  }
  float a = smoothstep(1.0, 0.82, d) * amount;
  if (a < 0.02) discard;
  vec3 c = color * vShade;
  if (kind > 0.5) c *= 1.0 - smoothstep(0.06, 0.0, abs(q.x)) * 0.25;
  gl_FragColor = vec4(c, a);
}`;

export function Flutter({ kind, count }: { kind: "petals" | "leaves"; count: number }) {
  const live = useEnv();
  const mesh = useRef<THREE.Mesh>(null);
  const { geometry, material } = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, kind === "petals" ? 0.8 : 1.2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.attributes.uv = base.attributes.uv;
    const r = rng(kind === "petals" ? 501 : 777);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seeds.set([(r() - 0.5) * 18, r() * 14, -r() * 36 + 6, r()], i * 4);
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    const m = new THREE.ShaderMaterial({
      vertexShader: flutterVertex,
      fragmentShader: flutterFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        time: { value: 0 },
        drift: { value: new THREE.Vector2() },
        origin: { value: new THREE.Vector3() },
        fall: { value: kind === "petals" ? 0.55 : 0.8 },
        size: { value: kind === "petals" ? 0.11 : 0.16 },
        color: { value: new THREE.Color() },
        amount: { value: 0 },
        kind: { value: kind === "petals" ? 0 : 1 },
      },
    });
    return { geometry: g, material: m };
  }, [kind, count]);
  useEffect(() => () => (geometry.dispose(), material.dispose()), [geometry, material]);
  useFrame((state) => {
    const amount = kind === "petals" ? live.petals : live.leaves;
    if (mesh.current) mesh.current.visible = amount > 0.02;
    if (amount <= 0.02) return;
    material.uniforms.time.value = state.clock.elapsedTime;
    material.uniforms.drift.value.copy(live.windOffset);
    material.uniforms.origin.value.set(state.camera.position.x, 0.3, state.camera.position.z - 4);
    material.uniforms.amount.value = Math.min(1, amount * 1.1);
    const c = material.uniforms.color.value as THREE.Color;
    if (kind === "petals") c.set("#ffc4dc").lerp(live.particleColor, 0.35);
    else c.set("#e39a52").lerp(live.particleColor, 0.3);
  });
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} />;
}

/* ─────────────── Shooting stars: occasional, randomized, with a glowing head and fading trail ─────────────── */

const trailFragment = /* glsl */ `
uniform vec3 color; uniform float alpha;
varying vec2 vUv;
void main() {
  // vUv.x: 0 = tail … 1 = head. Narrow in the middle of the quad, brightest at the head.
  float along = pow(vUv.x, 2.2);
  float across = 1.0 - smoothstep(0.0, 0.5, abs(vUv.y - 0.5));
  float a = along * across * alpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(color * (0.7 + 0.6 * vUv.x), a);
}`;

interface Meteor {
  active: boolean;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  length: number;
  life: number;
  age: number;
}

export function ShootingStars() {
  const live = useEnv();
  const POOL = 3;
  const glow = useMemo(() => glowTexture(), []);
  const parts = useMemo(
    () =>
      Array.from({ length: POOL }, () => ({
        trail: new THREE.ShaderMaterial({
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
          fragmentShader: trailFragment,
          transparent: true,
          depthWrite: false,
          fog: false,
          blending: THREE.AdditiveBlending,
          uniforms: { color: { value: new THREE.Color("#e9e4ff") }, alpha: { value: 0 } },
        }),
        head: new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 }),
      })),
    [glow],
  );
  const meteors = useRef<Meteor[]>(
    Array.from({ length: POOL }, () => ({ active: false, start: new THREE.Vector3(), dir: new THREE.Vector3(), speed: 0, length: 0, life: 0, age: 0 })),
  );
  const groups = useRef<Array<THREE.Group | null>>([]);
  const trails = useRef<Array<THREE.Mesh | null>>([]);
  const heads = useRef<Array<THREE.Sprite | null>>([]);
  const nextAt = useRef(6); // first appearance a few seconds in; later spacing is randomized
  const clock = useRef(0);
  useEffect(() => () => (parts.forEach((p) => (p.trail.dispose(), p.head.dispose())), glow.dispose()), [parts, glow]);

  const tmpV = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    clock.current += Math.min(dt, 0.1);
    // Only when stars are out: night presets, not golden hour.
    const visibility = THREE.MathUtils.clamp(live.stars * 1.4 - live.sunset * 0.8, 0, 1);
    const rate = live.shootingStars * visibility; // per minute
    if (rate > 0.05 && clock.current >= nextAt.current) {
      const m = meteors.current.find((x) => !x.active);
      if (m) {
        const cam = state.camera.position;
        m.active = true;
        m.age = 0;
        m.start.set(cam.x + (Math.random() - 0.2) * 220, 70 + Math.random() * 90, cam.z - 200 - Math.random() * 60);
        const ang = THREE.MathUtils.degToRad(195 + Math.random() * 30); // down-left, varied trajectories
        m.dir.set(Math.cos(ang), Math.sin(ang) * 0.55, 0).normalize();
        if (Math.random() < 0.3) m.dir.x *= -1; // occasionally the other way
        m.speed = 90 + Math.random() * 110;
        m.length = 16 + Math.random() * 22;
        m.life = 0.7 + Math.random() * 0.8;
      }
      // Exponential spacing keeps appearances occasional and irregular.
      nextAt.current = clock.current + Math.max(2.5, -Math.log(1 - Math.random()) * (60 / rate));
    }
    meteors.current.forEach((m, i) => {
      const g = groups.current[i];
      if (!g) return;
      if (!m.active) {
        g.visible = false;
        return;
      }
      m.age += Math.min(dt, 0.1);
      const t = m.age / m.life;
      if (t >= 1) {
        m.active = false;
        g.visible = false;
        return;
      }
      g.visible = true;
      const fade = Math.sin(Math.PI * Math.min(1, t * 1.05)); // fade in → fade out
      const head = tmpV.copy(m.start).addScaledVector(m.dir, m.speed * m.age);
      const trail = trails.current[i];
      if (trail) {
        trail.position.copy(head).addScaledVector(m.dir, -m.length / 2);
        trail.rotation.z = Math.atan2(m.dir.y, m.dir.x);
        trail.scale.set(m.length * (0.4 + 0.6 * Math.min(1, t * 3)), 0.35, 1);
        parts[i].trail.uniforms.alpha.value = fade * 0.9;
      }
      const h = heads.current[i];
      if (h) {
        h.position.copy(head);
        h.scale.setScalar(3.2);
        parts[i].head.opacity = fade;
      }
    });
  });

  return (
    <group>
      {parts.map((p, i) => (
        <group key={i} ref={(el) => void (groups.current[i] = el)} visible={false}>
          <mesh ref={(el) => void (trails.current[i] = el)} material={p.trail} renderOrder={-6}>
            <planeGeometry args={[1, 1]} />
          </mesh>
          <sprite ref={(el) => void (heads.current[i] = el)} material={p.head} renderOrder={-5} />
        </group>
      ))}
    </group>
  );
}

/* ─────────────── Horizon haze: a soft band of atmosphere between the street and the skyline ─────────────── */

export function Haze() {
  const live = useEnv();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { color: { value: new THREE.Color() }, amount: { value: 0.3 }, time: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 color; uniform float amount; uniform float time; varying vec2 vUv;
          void main(){
            float band = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
            float drift = 0.85 + 0.15 * sin(vUv.x * 9.0 + time * 0.05) * sin(vUv.x * 3.1 - time * 0.03);
            gl_FragColor = vec4(color, band * amount * 0.55 * drift);
          }`,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame((state) => {
    material.uniforms.color.value.copy(live.fog).lerp(live.skyHorizon, 0.45);
    material.uniforms.amount.value = live.haze;
    material.uniforms.time.value = state.clock.elapsedTime;
  });
  return (
    <mesh position={[0, 9, -118]} material={material} renderOrder={-6}>
      <planeGeometry args={[320, 34]} />
    </mesh>
  );
}
