import { describe, expect, it } from "vitest";
import { todaySummary, toCsv } from "./summary";

const now = new Date(2026, 11, 21, 15, 0, 0);
const at = (d, h) => new Date(2026, 11, d, h, 0, 0).getTime() / 1000;
const item = (over) => ({ hash: "0xaa", logIndex: 0, dir: "in", counterparty: "0x52908400098527886E0F7030069857D2E4169EE7", value: 1n, ts: at(21, 10), label: null, ...over });

describe("todaySummary", () => {
  it("counts incoming payments from today only", () => {
    const items = [
      item({ value: 2_000000n, ts: at(21, 0) }),
      item({ value: 3_500000n, ts: at(21, 14) }),
      item({ dir: "out", value: 9_000000n }),
      item({ value: 7_000000n, ts: at(20, 23) }),
    ];
    expect(todaySummary(items, now)).toEqual({ total: 5_500000n, count: 2 });
  });
});

describe("toCsv", () => {
  it("writes the header only for an empty list", () => {
    expect(toCsv([])).toBe("date,direction,counterparty,amount_usdc,label,tx_hash\n");
  });
  it("formats the amount and quotes a label with comma and quotes", () => {
    const line = toCsv([item({ value: 1_500000n, label: 'Bill, "dinner"' })]).split("\n")[1];
    expect(line).toBe(`${new Date(at(21, 10) * 1000).toISOString()},in,0x52908400098527886E0F7030069857D2E4169EE7,1.5,"Bill, ""dinner""",0xaa`);
  });
  it("never puts a thousands separator in the amount", () => {
    expect(toCsv([item({ value: 1234_500000n })]).split("\n")[1].split(",")[3]).toBe("1234.5");
  });
});
