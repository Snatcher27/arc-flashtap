import { describe, it, expect } from "vitest";
import { groupAddress, shortAddress } from "./format";

describe("address formatting", () => {
  const a = "0x52908400098527886e0f7030069857d2e4169ee7";
  it("shows the full checksummed address in groups of 4", () => {
    expect(groupAddress(a)).toBe("0x 5290 8400 0985 2788 6E0F 7030 0698 57D2 E416 9EE7");
  });
  it("shortens for compact places", () => {
    expect(shortAddress(a)).toBe("0x5290…9EE7");
  });
  it("returns empty text for missing or invalid input", () => {
    expect(groupAddress(undefined)).toBe("");
    expect(shortAddress("nope")).toBe("");
  });
});
