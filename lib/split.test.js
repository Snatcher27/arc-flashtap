import { describe, expect, it } from "vitest";
import { splitAmount } from "./split";

describe("splitAmount", () => {
  it("gives remainder units to the first people", () => {
    expect(splitAmount(10_000000n, 3)).toEqual([3333334n, 3333333n, 3333333n]);
  });
  it("one person pays everything", () => {
    expect(splitAmount(5n, 1)).toEqual([5n]);
  });
  it("throws for zero people", () => {
    expect(() => splitAmount(1n, 0)).toThrow();
  });
  it("never makes a zero share", () => {
    expect(() => splitAmount(2n, 3)).toThrow("Amount too small to split");
  });
});
