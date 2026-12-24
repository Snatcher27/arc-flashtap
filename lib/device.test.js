import { describe, expect, it } from "vitest";
import { canRender3D } from "./device";

const GOOD = { reducedMotion: false, webgl: true, saveData: false, cores: 8, memory: 8 };

describe("canRender3D", () => {
  it("is true on a capable device", () => {
    expect(canRender3D(GOOD)).toBe(true);
  });

  it.each([
    ["reduced motion", { reducedMotion: true }],
    ["no WebGL", { webgl: false }],
    ["Save-Data", { saveData: true }],
    ["4 cores", { cores: 4 }],
    ["2 GB memory", { memory: 2 }],
  ])("is false with %s", (_, change) => {
    expect(canRender3D({ ...GOOD, ...change })).toBe(false);
  });

  it("is true when memory is not reported (Safari)", () => {
    expect(canRender3D({ ...GOOD, memory: undefined })).toBe(true);
  });
});
