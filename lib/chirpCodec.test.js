import { describe, it, expect } from "vitest";
import { packBytes, unpackBytes } from "./chirpCodec";

describe("chirp text codec", () => {
  it("round-trips arbitrary bytes, including leading zeros", () => {
    for (const bytes of [new Uint8Array([0, 0, 255, 1]), new Uint8Array(59).map((_, i) => (i * 37) % 256), new Uint8Array([7])]) {
      expect(unpackBytes(packBytes(bytes))).toEqual(bytes);
    }
  });

  it("only uses chars 1..127 (no NUL) and is shorter than base64", () => {
    const bytes = new Uint8Array(59).fill(255);
    const text = packBytes(bytes);
    for (const ch of text) expect(ch.charCodeAt(0)).toBeGreaterThanOrEqual(1), expect(ch.charCodeAt(0)).toBeLessThanOrEqual(127);
    expect(text.length).toBeLessThan(Math.ceil(59 / 3) * 4);
  });

  it("returns null for text with chars outside the alphabet", () => {
    expect(unpackBytes("\u0000abc")).toBeNull();
    expect(unpackBytes("é")).toBeNull();
    expect(unpackBytes("")).toBeNull();
  });
});
