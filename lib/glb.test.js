import { describe, it, expect } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readGlb } from "./glb";

const GLB = join(process.cwd(), "public/3d/flashtap.glb");
const WEBP = join(process.cwd(), "public/3d/hero.webp");

function glbBuffer(json, bin = new Uint8Array(0)) {
  let text = JSON.stringify(json);
  while (text.length % 4) text += " ";
  const jsonBytes = new TextEncoder().encode(text);
  const binPad = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + jsonBytes.length + (bin.length ? 8 + bin.length + binPad : 0);
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buf, 20, jsonBytes.length).set(jsonBytes);
  if (bin.length) {
    const at = 20 + jsonBytes.length;
    view.setUint32(at, bin.length + binPad, true);
    view.setUint32(at + 4, 0x004e4942, true);
    new Uint8Array(buf, at + 8, bin.length).set(bin);
  }
  return new Uint8Array(buf);
}

describe("readGlb", () => {
  it("parses the JSON chunk and BIN length of a small GLB", () => {
    const { json, binLength } = readGlb(glbBuffer({ asset: { version: "2.0" } }, new Uint8Array(6)));
    expect(json.asset.version).toBe("2.0");
    expect(binLength).toBe(8);
  });

  it("rejects a file that is not a GLB", () => {
    expect(() => readGlb(new Uint8Array(20))).toThrow(/glb/i);
  });

  it("rejects a GLB whose BIN chunk runs past the end", () => {
    const whole = glbBuffer({ asset: { version: "2.0" } }, new Uint8Array(16));
    const cut = whole.slice(0, whole.length - 8);
    new DataView(cut.buffer).setUint32(8, cut.length, true);
    expect(() => readGlb(cut)).toThrow(/truncated/i);
  });

  it("rejects a GLB whose first chunk is not JSON", () => {
    const bytes = glbBuffer({ asset: { version: "2.0" } });
    new DataView(bytes.buffer).setUint32(16, 0x004e4942, true);
    expect(() => readGlb(bytes)).toThrow(/json/i);
  });
});

describe("public/3d/flashtap.glb", () => {
  it("has nodes named Card and Coin", () => {
    const { json } = readGlb(readFileSync(GLB));
    const names = json.nodes.map((n) => n.name);
    expect(names).toContain("Card");
    expect(names).toContain("Coin");
  });

  it("does not need Draco", () => {
    const { json } = readGlb(readFileSync(GLB));
    expect(json.extensionsUsed ?? []).not.toContain("KHR_draco_mesh_compression");
  });

  it("is under 300 000 bytes", () => {
    expect(statSync(GLB).size).toBeLessThan(300000);
  });
});

describe("public/3d/hero.webp", () => {
  it("exists and is under 200 000 bytes", () => {
    const bytes = readFileSync(WEBP);
    expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
    expect(bytes.length).toBeLessThan(200000);
  });
});
