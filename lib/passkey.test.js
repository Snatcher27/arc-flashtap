import { describe, expect, it } from "vitest";
import { passkeyAvailable, passkeyCapabilities, passkeyErrorMessage, restoreCredential, routeRpc, serializeCredential } from "./passkey";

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
