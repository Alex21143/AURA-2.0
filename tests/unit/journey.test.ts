import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { KEYFRAMES, PLACES, U_MAX, clampU, placeAt, placeBlend, samplePath, stepTravel, uFromLayout } from "@/lib/journey";

const P = new THREE.Vector3();
const D = new THREE.Vector3();

describe("journey path", () => {
  it("passes exactly through every keyframe position", () => {
    KEYFRAMES.forEach((k, i) => {
      samplePath(i, P, D);
      expect(P.distanceTo(new THREE.Vector3(...k.pos))).toBeLessThan(1e-3);
    });
  });
  it("looks toward each keyframe's target at the keyframe", () => {
    KEYFRAMES.forEach((k, i) => {
      samplePath(i, P, D);
      const want = new THREE.Vector3(...k.look).sub(new THREE.Vector3(...k.pos)).normalize();
      expect(D.angleTo(want)).toBeLessThan(0.01);
    });
  });
  it("is continuous: no camera jumps or sudden turns anywhere along the path", () => {
    const prevP = new THREE.Vector3();
    const prevD = new THREE.Vector3();
    samplePath(0, prevP, prevD);
    let maxStep = 0;
    let maxTurn = 0;
    for (let u = 0.01; u <= U_MAX + 1e-9; u += 0.01) {
      samplePath(u, P, D);
      maxStep = Math.max(maxStep, P.distanceTo(prevP));
      maxTurn = Math.max(maxTurn, D.angleTo(prevD));
      prevP.copy(P);
      prevD.copy(D);
    }
    expect(maxStep).toBeLessThan(1.2); // ≤ 1.2 units per 1% of a keyframe span
    expect(maxTurn).toBeLessThan(0.06); // < 3.5° per step: smooth rotation
  });
  it("travels a long way through the world (not a small back-and-forth)", () => {
    const start = new THREE.Vector3();
    samplePath(0, start, D);
    let length = 0;
    const prev = start.clone();
    for (let u = 0.02; u <= U_MAX; u += 0.02) {
      samplePath(u, P, D);
      length += P.distanceTo(prev);
      prev.copy(P);
    }
    expect(length).toBeGreaterThan(350);
    expect(P.distanceTo(start)).toBeGreaterThan(250);
  });
  it("keeps the camera above ground/water everywhere", () => {
    for (let u = 0; u <= U_MAX; u += 0.05) {
      samplePath(u, P, D);
      expect(P.y).toBeGreaterThan(1.2);
    }
  });
  it("clamps out-of-range and invalid parameters", () => {
    expect(clampU(-3)).toBe(0);
    expect(clampU(99)).toBe(U_MAX);
    expect(clampU(Number.NaN)).toBe(0);
  });
});

describe("places", () => {
  it("are ordered along the path and each is the nearest place at its own arrival point", () => {
    for (let i = 1; i < PLACES.length; i++) expect(PLACES[i].u).toBeGreaterThan(PLACES[i - 1].u);
    for (const p of PLACES) expect(placeAt(p.u).id).toBe(p.id);
  });
  it("blend atmosphere continuously between neighbouring places", () => {
    let prev = placeBlend(0);
    for (let u = 0.02; u <= U_MAX; u += 0.02) {
      const b = placeBlend(u);
      expect(b.f).toBeGreaterThanOrEqual(0);
      expect(b.f).toBeLessThanOrEqual(1);
      if (b.a.id === prev.a.id) expect(Math.abs(b.f - prev.f)).toBeLessThan(0.08);
      prev = b;
    }
  });
});

describe("travel easing", () => {
  it("reaches the target without overshoot, accelerating and decelerating", () => {
    let u = 1;
    let v = 0;
    const speeds: number[] = [];
    for (let i = 0; i < 600 && u !== 9; i++) {
      const r = stepTravel(u, v, 9, 1 / 60, "travel");
      expect(r.u).toBeLessThanOrEqual(9);
      speeds.push(Math.abs(r.v));
      u = r.u;
      v = r.v;
    }
    expect(u).toBe(9);
    const peak = speeds.indexOf(Math.max(...speeds));
    expect(peak).toBeGreaterThan(5); // eases in
    expect(speeds[speeds.length - 2]).toBeLessThan(Math.max(...speeds) / 4); // eases out
    expect(Math.max(...speeds)).toBeLessThanOrEqual(1.8 + 1e-6); // capped: a long trip is a journey, not a jump
  });
  it("settles much faster when following scroll", () => {
    const run = (mode: "scroll" | "travel") => {
      let u = 2;
      let v = 0;
      let n = 0;
      while (Math.abs(u - 3) > 0.001 && n < 1000) {
        ({ u, v } = stepTravel(u, v, 3, 1 / 60, mode));
        n++;
      }
      return n;
    };
    expect(run("scroll")).toBeLessThan(run("travel"));
  });
});

describe("scroll → path mapping", () => {
  const blocks = [
    { top: 0, height: 1000, from: 0, to: 1.5 },
    { top: 1200, height: 800, from: 2, to: 3 },
    { top: 2400, height: 600, from: 4, to: 5 },
  ];
  it("maps positions inside blocks linearly", () => {
    expect(uFromLayout(blocks, 0)).toBe(0);
    expect(uFromLayout(blocks, 500)).toBeCloseTo(0.75);
    expect(uFromLayout(blocks, 1600)).toBeCloseTo(2.5);
  });
  it("interpolates across gaps and clamps at the ends", () => {
    expect(uFromLayout(blocks, 1100)).toBeCloseTo(1.75);
    expect(uFromLayout(blocks, -50)).toBe(0);
    expect(uFromLayout(blocks, 99999)).toBe(5);
  });
  it("is monotonic in scroll position", () => {
    let prev = -1;
    for (let y = 0; y < 3200; y += 25) {
      const u = uFromLayout(blocks, y);
      expect(u).toBeGreaterThanOrEqual(prev);
      prev = u;
    }
  });
});
