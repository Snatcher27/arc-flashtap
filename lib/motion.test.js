import { describe, it, expect } from "vitest";
import { easeOutCubic, countUpValue } from "./motion";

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
