import { describe, expect, it } from "vitest";
import { reportPayment } from "./reportPayment";

describe("reportPayment", () => {
  it("posts only the network, the transaction hash and how the payment started", async () => {
    const calls = [];
    await reportPayment({ net: "testnet", tx: "0xab", source: "chirp" }, async (url, init) => calls.push([url, init]));
    expect(calls[0][0]).toBe("/api/stats");
    expect(JSON.parse(calls[0][1].body)).toEqual({ net: "testnet", tx: "0xab", source: "chirp" });
    expect(calls[0][1].keepalive).toBe(true);
  });
  it("never throws: a payment must not fail because the counter did", async () => {
    await expect(reportPayment({ net: "testnet", tx: "0xab", source: null }, async () => { throw new Error("offline"); })).resolves.toBeUndefined();
  });
});
