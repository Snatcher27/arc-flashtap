import { describe, expect, it } from "vitest";
import { identicon } from "./avatar";

const A = "0x3137c615f3f3b1e7c8f75390f8ccb128f4d11a3a";
const B = "0x9336e3F0B913C4316F75918fDb88aA5e1fe49d0c";

describe("identicon", () => {
  it("is the same for the same address in any letter case", () => {
    expect(identicon(A)).toEqual(identicon(A.toUpperCase().replace("0X", "0x")));
  });
  it("differs between addresses", () => {
    expect(identicon(A)).not.toEqual(identicon(B));
  });
  it("is a mirrored 5x5 grid with a hex colour", () => {
    const { color, cells } = identicon(A);
    expect(color).toMatch(/^#[0-9a-f]{6}$/);
    expect(cells).toHaveLength(25);
    for (let r = 0; r < 5; r++) {
      expect(cells[r * 5]).toBe(cells[r * 5 + 4]);
      expect(cells[r * 5 + 1]).toBe(cells[r * 5 + 3]);
    }
  });
});
