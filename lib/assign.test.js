import { describe, expect, it } from "vitest";
import { assignPayments } from "./assign";

const TO = "0x9336e3F0B913C4316Fc75918fDb88aA5e1fe49Dc";
const A = { id: "0xaaaaaaaa", to: TO, amount: 5_000000n, createdBlock: 100n, createdAt: 1 };
const B = { id: "0xbbbbbbbb", to: TO, amount: 5_000000n, createdBlock: 200n, createdAt: 2 };
const transfer = (txHash, block, value = 5_000000n, to = TO) => ({ kind: "transfer", to, value, block, txHash });

describe("assignPayments", () => {
  it("gives one direct transfer to the older of two equal invoices only", () => {
    const m = assignPayments([B, A], [transfer("0x1", 300n)]);
    expect(m.get(A.id)).toEqual({ kind: "transfer", txHash: "0x1", exact: false });
    expect(m.has(B.id)).toBe(false);
  });
  it("pays both when two transfers arrive", () => {
    const m = assignPayments([A, B], [transfer("0x1", 300n), transfer("0x2", 301n)]);
    expect(m.get(A.id).txHash).toBe("0x1");
    expect(m.get(B.id).txHash).toBe("0x2");
  });
  it("never lets a transfer pay an invoice created after it", () => {
    const m = assignPayments([B], [transfer("0x1", 150n)]);
    expect(m.size).toBe(0);
  });
  it("matches a Gateway payment by exact request id, before amount matching", () => {
    const m = assignPayments([A, B], [{ kind: "gateway", requestId: B.id, to: TO, value: 5_000000n, block: 300n, txHash: "0xg" }]);
    expect(m.get(B.id)).toEqual({ kind: "gateway", txHash: "0xg", exact: true });
    expect(m.has(A.id)).toBe(false);
  });
  it("compares recipients case-insensitively and needs the exact value", () => {
    const m = assignPayments([A], [transfer("0x1", 300n, 4_999999n), transfer("0x2", 301n, 5_000000n, TO.toLowerCase())]);
    expect(m.get(A.id).txHash).toBe("0x2");
  });
});
