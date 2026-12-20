import { describe, it, expect } from "vitest";
import { encodeRequest, decodeRequest, requestToUrl, requestFromUrl, newRequestId } from "./payload";

const base = {
  network: "testnet",
  to: "0x52908400098527886E0F7030069857D2E4169EE7",
  amount: 5000000n,
  id: "0x0a1b2c3d",
  note: "Chai",
};

describe("request payload", () => {
  it.each(["", "Chai", "चाय ☕"])("round-trips note %j", (note) => {
    const r = { ...base, note };
    expect(decodeRequest(encodeRequest(r))).toEqual(r);
  });

  it("checksums the address and preserves mainnet", () => {
    const r = { ...base, network: "mainnet", to: base.to.toLowerCase() };
    expect(decodeRequest(encodeRequest(r))).toEqual({ ...r, to: base.to });
  });

  it("truncates long notes to 24 bytes on a UTF-8 boundary", () => {
    const out = decodeRequest(encodeRequest({ ...base, note: "चाय".repeat(5) }));
    expect(new TextEncoder().encode(out.note).length).toBeLessThanOrEqual(24);
    expect(out.note).toBe("चाय".repeat(5).slice(0, 8));
  });

  it("stays under 60 bytes", () => {
    expect(encodeRequest({ ...base, note: "x".repeat(40) }).length).toBeLessThanOrEqual(59);
  });

  it("rejects malformed buffers", () => {
    const good = encodeRequest(base);
    const wrongVersion = good.slice(); wrongVersion[0] = 9;
    const wrongNetwork = good.slice(); wrongNetwork[1] = 7;
    const zeroAmount = encodeRequest({ ...base, amount: 0n });
    expect(decodeRequest(wrongVersion)).toBeNull();
    expect(decodeRequest(wrongNetwork)).toBeNull();
    expect(decodeRequest(good.slice(0, 10))).toBeNull();
    expect(decodeRequest(zeroAmount)).toBeNull();
    expect(decodeRequest(new Uint8Array())).toBeNull();
    expect(decodeRequest(null)).toBeNull();
  });

  it("round-trips through a /pay link", () => {
    const url = new URL(requestToUrl(base, "https://x.app"));
    expect(url.pathname).toBe("/pay");
    expect(requestFromUrl(url.searchParams)).toEqual(base);
    expect(requestFromUrl(new URLSearchParams("r=%%%"))).toBeNull();
    expect(requestFromUrl(new URLSearchParams(""))).toBeNull();
  });

  it("makes 4-byte hex request ids", () => {
    const id = newRequestId();
    expect(id).toMatch(/^0x[0-9a-f]{8}$/);
    expect(newRequestId()).not.toBe(id);
  });
});

describe("name in request links", () => {
  const req = { network: "testnet", to: "0x3137c615f3f3b1e7c8f75390f8ccb128f4d11a3a", amount: 1_000000n, id: "0x11112222", note: "Chai" };
  it("adds a cleaned name and reads it back", async () => {
    const { requestToUrl, nameFromUrl, requestFromUrl } = await import("./payload");
    const url = new URL(requestToUrl(req, "https://x.test", "  Anuj  Studio "));
    expect(nameFromUrl(url.searchParams)).toBe("Anuj Studio");
    expect(requestFromUrl(url.searchParams).amount).toBe(1_000000n);
  });
  it("leaves the link unchanged without a name", async () => {
    const { requestToUrl, nameFromUrl } = await import("./payload");
    const url = requestToUrl(req, "https://x.test", "   ");
    expect(url).not.toContain("&n=");
    expect(nameFromUrl(new URL(url).searchParams)).toBe("");
  });
  it("cleans a hostile name from the URL", async () => {
    const { nameFromUrl } = await import("./payload");
    expect(nameFromUrl(new URLSearchParams(`n=${encodeURIComponent("x".repeat(80) + "\u0007")}`))).toHaveLength(40);
  });
});

describe("nameFor", () => {
  const req = { network: "testnet", to: "0x3137c615f3f3b1e7c8f75390f8ccb128f4d11a3a", amount: 1_000000n, id: "0x11112222", note: "" };
  it("gives the link's name only for the request that link carries", async () => {
    const { requestToUrl, requestFromUrl, nameFor } = await import("./payload");
    const params = new URL(requestToUrl(req, "https://x.test", "Anuj")).searchParams;
    expect(nameFor(params, requestFromUrl(params))).toBe("Anuj");
    expect(nameFor(params, { ...requestFromUrl(params), id: "0x99999999" })).toBe("");
    expect(nameFor(params, null)).toBe("");
  });
});
