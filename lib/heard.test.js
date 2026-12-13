import { describe, it, expect } from "vitest";
import { mergeHeard } from "./heard";

const req = (id) => ({ network: "testnet", to: "0x52908400098527886E0F7030069857D2E4169EE7", amount: 1n, id, note: "" });

describe("mergeHeard", () => {
  it("keeps one entry per request id, newest first", () => {
    let list = mergeHeard([], req("0x00000001"));
    list = mergeHeard(list, req("0x00000001"));
    expect(list).toHaveLength(1);
    list = mergeHeard(list, req("0x00000002"));
    expect(list.map((r) => r.id)).toEqual(["0x00000002", "0x00000001"]);
    list = mergeHeard(list, req("0x00000001"));
    expect(list.map((r) => r.id)).toEqual(["0x00000001", "0x00000002"]);
  });

  it("keeps at most 5", () => {
    let list = [];
    for (let i = 1; i <= 6; i++) list = mergeHeard(list, req(`0x0000000${i}`));
    expect(list).toHaveLength(5);
    expect(list[0].id).toBe("0x00000006");
  });
});
