import { describe, expect, it } from "vitest";
import { passkeyAvailable, passkeyCapabilities, passkeyErrorMessage, passkeyUsername, restoreCredential, routeRpc, serializeCredential } from "./passkey";

describe("passkeyAvailable", () => {
  it("is off on mainnet", () => {
    expect(passkeyAvailable("mainnet", "TEST_CLIENT_KEY:x")).toEqual({ ok: false, reason: "Not available on Mainnet yet" });
  });
  it("needs a client key", () => {
    expect(passkeyAvailable("testnet", "")).toEqual({ ok: false, reason: "Passkey wallets are not set up" });
  });
  it("is on for testnet with a key", () => {
    expect(passkeyAvailable("testnet", "TEST_CLIENT_KEY:x")).toEqual({ ok: true });
  });
});

describe("credential storage", () => {
  it("round-trips id and public key", () => {
    expect(restoreCredential(serializeCredential({ id: "a", publicKey: "0x04ab" }))).toEqual({ id: "a", publicKey: "0x04ab" });
  });
  it("rejects bad or partial json", () => {
    expect(restoreCredential("{")).toBeNull();
    expect(restoreCredential('{"id":"a"}')).toBeNull();
    expect(restoreCredential(null)).toBeNull();
  });
});

describe("passkeyCapabilities", () => {
  it("limits passkey wallets to direct pay on Arc", () => {
    expect(passkeyCapabilities(true)).toEqual({ gatewayPay: false, deposit: false, bridge: false, directPay: true });
  });
  it("leaves other wallets untouched", () => {
    expect(passkeyCapabilities(false)).toEqual({ gatewayPay: true, deposit: true, bridge: true, directPay: true });
  });
});

describe("routeRpc", () => {
  it("sends transactions as sponsored user operations", () => {
    expect(routeRpc("eth_sendTransaction")).toBe("userop");
    expect(routeRpc("eth_signTypedData_v4")).toBe("provider");
  });
});

describe("passkeyErrorMessage", () => {
  it("explains a rejected client key", () => {
    const e = Object.assign(new Error("An unknown RPC error occurred."), { details: "Invalid credentials." });
    expect(passkeyErrorMessage(e)).toBe("Circle rejected this app's client key. Check the key and its allowed domain in Circle Console. (Invalid credentials.)");
  });
  it("shows the server's own words for other RPC errors", () => {
    const e = Object.assign(new Error("An unknown RPC error occurred."), { details: "Something else" });
    expect(passkeyErrorMessage(e)).toBe("Something else");
  });
  it("walks the cause chain", () => {
    const e = Object.assign(new Error("An unknown RPC error occurred."), { cause: { message: "Invalid credentials." } });
    expect(passkeyErrorMessage(e)).toMatch(/client key/);
  });
});

describe("passkeyUsername", () => {
  it("turns a typed name into a valid, unique Circle username", () => {
    expect(passkeyUsername("Anuj Studio", "a1b2c3")).toBe("Anuj_Studio_a1b2c3");
  });
  it("drops characters Circle does not allow", () => {
    expect(passkeyUsername("अनुज ✨ shop!", "a1b2c3")).toBe("shop_a1b2c3");
  });
  it("falls back to flashtap when nothing usable is left", () => {
    expect(passkeyUsername("", "a1b2c3")).toBe("flashtap_a1b2c3");
    expect(passkeyUsername("   ", "a1b2c3")).toBe("flashtap_a1b2c3");
  });
  it("stays within 5 to 50 allowed characters", () => {
    const u = passkeyUsername("x".repeat(80), "a1b2c3");
    expect(u.length).toBe(50);
    expect(u).toMatch(/^[A-Za-z0-9_@.:+-]{5,50}$/);
    expect(u.endsWith("_a1b2c3")).toBe(true);
  });
});

import { passkeyBlocked, userOpTxHash } from "./passkey";
describe("userOpTxHash", () => {
  it("returns the tx hash of a successful user operation", () => {
    expect(userOpTxHash({ success: true, receipt: { transactionHash: "0xabc" } })).toBe("0xabc");
  });
  it("throws when the inner call reverted", () => {
    expect(() => userOpTxHash({ success: false, receipt: { transactionHash: "0xabc" } })).toThrow("Payment reverted");
  });
});
describe("passkeyBlocked", () => {
  it("blocks a passkey wallet on Mainnet", () => {
    expect(passkeyBlocked(true, "mainnet")).toBe("Passkey wallets work on Arc Testnet only. Switch to Testnet to use this wallet.");
  });
  it("allows Testnet and other wallets", () => {
    expect(passkeyBlocked(true, "testnet")).toBeNull();
    expect(passkeyBlocked(false, "mainnet")).toBeNull();
  });
});

import { waitUserOp } from "./passkey";
describe("waitUserOp", () => {
  it("waits with a timeout and returns the tx hash", async () => {
    let seen;
    const bundler = { waitForUserOperationReceipt: async (args) => ((seen = args), { success: true, receipt: { transactionHash: "0xt" } }) };
    expect(await waitUserOp(bundler, "0xh")).toBe("0xt");
    expect(seen).toMatchObject({ hash: "0xh", timeout: 120_000 });
  });
  it("turns a timeout into a clear message instead of spinning forever", async () => {
    const bundler = { waitForUserOperationReceipt: async () => { throw Object.assign(new Error("Timed out"), { name: "WaitForUserOperationReceiptTimeoutError" }); } };
    await expect(waitUserOp(bundler, "0xh")).rejects.toThrow("Payment not confirmed after 2 minutes. Check Activity before paying again.");
  });
});

describe("sponsorshipRefused", () => {
  it("spots Circle refusing to sponsor gas, anywhere in the cause chain", async () => {
    const { sponsorshipRefused } = await import("./passkey");
    expect(sponsorshipRefused({ details: "Paymaster RPC sponsorship is not enabled for this account." })).toBe(true);
    expect(sponsorshipRefused({ message: "wrapped", cause: { details: "Paymaster RPC sponsorship is not enabled for this account." } })).toBe(true);
  });
  it("ignores everything else, so nothing else is ever sent twice", async () => {
    const { sponsorshipRefused } = await import("./passkey");
    for (const m of ["User rejected the request.", "Transaction reverted", "rate limit exceeded", "insufficient funds"]) expect(sponsorshipRefused(new Error(m))).toBe(false);
    expect(sponsorshipRefused(null)).toBe(false);
  });
});

describe("routeRpc batch", () => {
  it("routeRpc sends flashtap_sendCalls to the bundler", () => {
    expect(routeRpc("flashtap_sendCalls")).toBe("userop");
  });
});
