import { describe, expect, it } from "vitest";
import { encodeFunctionData, erc20Abi } from "viem";
import { TAG_MARKER, tagSuffix, tagsIn } from "./tag";

const data = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: ["0x52908400098527886E0F7030069857D2E4169EE7", 1000n] });

describe("payment tag", () => {
  it("is the FLTP marker followed by the 4-byte request id", () => {
    expect(TAG_MARKER).toBe("464c5450");
    expect(tagSuffix("0x0A1B2C3D")).toBe("0x464c54500a1b2c3d");
  });
  it("finds the request id at the end of a tagged transfer", () => {
    expect(tagsIn(data + tagSuffix("0x0a1b2c3d").slice(2))).toEqual(["0x0a1b2c3d"]);
  });
  it("finds a tag nested inside a wrapped call (passkey user operation)", () => {
    const inner = (data + tagSuffix("0xdeadbeef").slice(2)).slice(2);
    expect(tagsIn(`0x1fad948c${"00".repeat(64)}${inner}${"00".repeat(20)}`)).toEqual(["0xdeadbeef"]);
  });
  it("returns nothing for an untagged transfer or missing input", () => {
    expect(tagsIn(data)).toEqual([]);
    expect(tagsIn(undefined)).toEqual([]);
  });
});
