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
    expect(m.get(B.id)).toEqual({ kind: "gateway", txHash: "0xg", exact: true, sourceKey: null });
    expect(m.has(A.id)).toBe(false);
  });
  it("compares recipients case-insensitively and needs the exact value", () => {
    const m = assignPayments([A], [transfer("0x1", 300n, 4_999999n), transfer("0x2", 301n, 5_000000n, TO.toLowerCase())]);
    expect(m.get(A.id).txHash).toBe("0x2");
  });
});

describe("assignPayments: review fixes", () => {
  it("does not mark a request Paid by a Gateway mint for less than its amount", () => {
    const m = assignPayments([A], [{ kind: "gateway", requestId: A.id, to: TO, value: 10_000n, block: 300n, txHash: "0xg" }]);
    expect(m.has(A.id)).toBe(false);
  });
  it("carries the Gateway source chain through", () => {
    const m = assignPayments([A], [{ kind: "gateway", requestId: A.id, to: TO, value: 5_000000n, sourceKey: "baseSepolia", block: 300n, txHash: "0xg" }]);
    expect(m.get(A.id).sourceKey).toBe("baseSepolia");
  });
});

import { watchSet } from "./assign";
describe("watchSet", () => {
  const inv = (request, createdAt) => ({ request: { ...request, network: "testnet" }, createdBlock: request.createdBlock, createdAt });
  it("includes older open invoices with the same recipient and amount, so a payment for them is not taken", () => {
    const C = { id: "0xcccccccc", to: TO, amount: 1n, createdBlock: 150n, createdAt: 3 };
    const live = { ...B, network: "testnet" };
    const set = watchSet([inv(A, 1), inv(C, 3), inv(B, 2)], live, 200n);
    expect(set.map((r) => r.id)).toEqual([A.id, B.id]);
    const m = assignPayments(set, [transfer("0x1", 300n)]);
    expect(m.has(B.id)).toBe(false);
  });
  it("is just the live request when there are no invoices", () => {
    expect(watchSet([], { ...A, network: "testnet" }, 100n).map((r) => r.id)).toEqual([A.id]);
  });
});

describe("assignPayments with tagged transfers", () => {
  const tagged = (txHash, block, tags, value = 5_000000n) => ({ kind: "transfer", to: TO, value, block, txHash, tags });
  it("gives a tagged transfer to its own request, even when an older one has the same amount", () => {
    const m = assignPayments([A, B], [tagged("0x1", 300n, [B.id])]);
    expect(m.get(B.id)).toEqual({ kind: "transfer", txHash: "0x1", exact: true });
    expect(m.has(A.id)).toBe(false);
  });
  it("never lets a transfer tagged for another request pay by amount", () => {
    const m = assignPayments([A], [tagged("0x1", 300n, ["0x12345678"])]);
    expect(m.size).toBe(0);
  });
  it("still matches untagged transfers by amount", () => {
    const m = assignPayments([A], [tagged("0x1", 300n, [])]);
    expect(m.get(A.id)).toEqual({ kind: "transfer", txHash: "0x1", exact: false });
  });
});
