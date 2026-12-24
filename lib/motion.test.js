import { describe, it, expect } from "vitest";
import { easeOutCubic, countUpValue, tiltFor, REVEAL_SCRIPT } from "./motion";

describe("easeOutCubic", () => {
  it("starts at 0 and ends at 1", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });
  it("is monotonic", () => {
    expect(easeOutCubic(0.25)).toBeLessThan(easeOutCubic(0.5));
    expect(easeOutCubic(0.5)).toBeLessThan(easeOutCubic(0.75));
  });
});

describe("countUpValue", () => {
  it("lands exactly on the target at t>=1", () => {
    expect(countUpValue(0n, 5_000000n, 1)).toBe(5_000000n);
    expect(countUpValue(0n, 5_000000n, 2)).toBe(5_000000n);
  });
  it("starts at from at t=0", () => {
    expect(countUpValue(2n, 10n, 0)).toBe(2n);
  });
  it("counts down too", () => {
    const v = countUpValue(10n, 2n, 0.5);
    expect(v > 2n && v < 10n).toBe(true);
  });
});

describe("tiltFor", () => {
  const box = { width: 100, height: 100 };
  it("is flat at the centre", () => {
    expect(tiltFor({ x: 50, y: 50, ...box })).toEqual({ rx: 0, ry: 0 });
  });
  it("reaches the max at a corner", () => {
    expect(tiltFor({ x: 0, y: 0, ...box })).toEqual({ rx: 6, ry: -6 });
    expect(tiltFor({ x: 0, y: 0, ...box }, 10)).toEqual({ rx: 10, ry: -10 });
  });
  it("clamps input outside the box", () => {
    expect(tiltFor({ x: 200, y: -50, ...box })).toEqual({ rx: 6, ry: 6 });
  });
  it("stays flat for an empty box", () => {
    expect(tiltFor({ x: 5, y: 5, width: 0, height: 100 })).toEqual({ rx: 0, ry: 0 });
    expect(tiltFor({ x: 5, y: 5, width: 100, height: 0 })).toEqual({ rx: 0, ry: 0 });
  });
});

describe("REVEAL_SCRIPT", () => {
  const run = ({ observer = true, reduced = false } = {}) => {
    const dataset = {};
    const window = { matchMedia: () => ({ matches: reduced }) };
    if (observer) window.IntersectionObserver = class {};
    new Function("window", "document", REVEAL_SCRIPT)(window, { documentElement: { dataset } });
    return dataset.reveal;
  };
  it("turns reveal on only with IntersectionObserver and motion allowed", () => {
    expect(run()).toBe("on");
    expect(run({ observer: false })).toBeUndefined();
    expect(run({ reduced: true })).toBeUndefined();
  });
});
