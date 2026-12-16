import { beforeEach, describe, expect, it } from "vitest";
import { invoicesKey, loadInvoices, saveInvoice } from "./invoices";

const ME = "0x9336e3F0B913C4316Fc75918fDb88aA5e1fe49Dc";
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.window = { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
});

describe("invoice storage", () => {
  it("keys by lowercase address", () => {
    expect(invoicesKey(ME)).toBe(`flashtap:invoices:${ME.toLowerCase()}`);
  });
  it("round-trips bigint amounts and blocks, newest first", () => {
    const request = { network: "testnet", to: ME, amount: 25_000000n, id: "0x0a1b2c3d", note: "Logo" };
    saveInvoice(ME, { request, invoice: { name: "Anuj Studio", forText: "Logo" }, createdBlock: 123n, createdAt: 1 });
    saveInvoice(ME, { request: { ...request, id: "0x0a1b2c3e" }, invoice: { name: "B", forText: "" }, createdBlock: 124n, createdAt: 2 });
    const list = loadInvoices(ME);
    expect(list).toHaveLength(2);
    expect(list[0].request.id).toBe("0x0a1b2c3e");
    expect(list[1].request.amount).toBe(25_000000n);
    expect(list[1].createdBlock).toBe(123n);
    expect(list[1].invoice.name).toBe("Anuj Studio");
  });
  it("survives corrupt storage", () => {
    localStorage.setItem(invoicesKey(ME), "{oops");
    expect(loadInvoices(ME)).toEqual([]);
  });
});
