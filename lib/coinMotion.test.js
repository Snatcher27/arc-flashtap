import { describe, expect, it } from "vitest";
import { IDLE_SPEED, SPIN_IN, coinPose } from "./coinMotion";

describe("coinPose", () => {
  it("starts invisible, a few turns away from facing the camera", () => {
    const p = coinPose(0);
    expect(p.scale).toBeCloseTo(0, 9);
    expect(p.spin).toBeLessThan(-2 * Math.PI);
  });

  it("spins in over about 1.2 s and settles facing the camera at full size", () => {
    expect(SPIN_IN).toBeGreaterThanOrEqual(1.1);
    expect(SPIN_IN).toBeLessThanOrEqual(1.3);
    const p = coinPose(SPIN_IN);
    expect(p.scale).toBeCloseTo(1, 6);
    expect(p.spin).toBeCloseTo(0, 6);
  });

  it("grows past full size a little on the way in, then settles", () => {
    const peak = Math.max(...Array.from({ length: 60 }, (_, i) => coinPose((i / 60) * SPIN_IN).scale));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.15);
  });

  it("spin only ever moves forward during the spin-in", () => {
    let last = -Infinity;
    for (let i = 0; i <= 60; i++) {
      const { spin } = coinPose((i / 60) * SPIN_IN);
      expect(spin).toBeGreaterThanOrEqual(last);
      last = spin;
    }
  });

  it("then turns slowly and steadily, at full size", () => {
    const a = coinPose(SPIN_IN + 1);
    const b = coinPose(SPIN_IN + 2);
    expect(a.scale).toBe(1);
    expect(b.spin - a.spin).toBeCloseTo(IDLE_SPEED, 6);
    expect(IDLE_SPEED).toBeGreaterThan(0);
    expect(IDLE_SPEED).toBeLessThan(1); // under one radian a second
  });

  it("is continuous where the spin-in hands over to the idle turn", () => {
    const before = coinPose(SPIN_IN - 1e-4);
    const after = coinPose(SPIN_IN + 1e-4);
    expect(Math.abs(after.spin - before.spin)).toBeLessThan(1e-2);
    expect(Math.abs(after.scale - before.scale)).toBeLessThan(1e-2);
  });

  it("clamps negative time to the start", () => {
    expect(coinPose(-1)).toEqual(coinPose(0));
  });
});
