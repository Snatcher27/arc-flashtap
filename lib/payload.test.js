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

describe("name in the chirp payload", () => {
  it("leaves a request without a name byte-for-byte as before", () => {
    expect(encodeRequest({ ...base, name: "" })).toEqual(encodeRequest(base));
    expect(decodeRequest(encodeRequest(base))).not.toHaveProperty("name");
  });

  it("round-trips a name", () => {
    expect(decodeRequest(encodeRequest({ ...base, name: "Anuj Studio" }))).toEqual({ ...base, name: "Anuj Studio" });
  });

  it("caps the name at 16 bytes on a UTF-8 boundary and keeps the chirp under 80 bytes", () => {
    const bytes = encodeRequest({ ...base, note: "x".repeat(40), name: "अनुज स्टूडियो बहुत लंबा नाम" });
    const out = decodeRequest(bytes);
    expect(new TextEncoder().encode(out.name).length).toBeLessThanOrEqual(16);
    expect(out.name.length).toBeGreaterThan(0);
    expect(bytes.length).toBeLessThanOrEqual(76);
  });

  it("cleans control characters out of a heard name", () => {
    expect(decodeRequest(encodeRequest({ ...base, name: "Ev\u0007il\nName" })).name).toBe("Ev il Name");
  });

  it("rejects a named payload with the wrong length or bad UTF-8", () => {
    const good = encodeRequest({ ...base, name: "Anuj" });
    expect(decodeRequest(good.slice(0, -1))).toBeNull();
    const bad = good.slice(); bad[bad.length - 1] = 0xff;
    expect(decodeRequest(bad)).toBeNull();
  });

  it("keeps the name out of the link's r= (the link carries it as n=)", () => {
    const url = new URL(requestToUrl({ ...base, name: "Anuj" }, "https://x.app"));
    expect(requestFromUrl(url.searchParams)).toEqual(base);
  });
});

describe("payeeName", () => {
  it("prefers the name heard with the request, else the link's n=", async () => {
    const { payeeName, requestToUrl, requestFromUrl } = await import("./payload");
    const params = new URL(requestToUrl(base, "https://x.app", "Link Name")).searchParams;
    expect(payeeName(params, { ...base, name: "Heard Name" })).toBe("Heard Name");
    expect(payeeName(params, requestFromUrl(params))).toBe("Link Name");
    expect(payeeName(new URLSearchParams(), base)).toBe("");
  });
});

describe("creation block in the link (b=)", () => {
  it("adds b= and reads it back for the link's own request", async () => {
    const { requestToUrl, requestFromUrl, blockFor } = await import("./payload");
    const params = new URL(requestToUrl(base, "https://x.app", "Anuj", 78_440_000n)).searchParams;
    expect(params.get("b")).toBe("78440000");
    expect(blockFor(params, requestFromUrl(params))).toBe(78_440_000n);
  });
  it("leaves b= out when the block is unknown", async () => {
    const { requestToUrl } = await import("./payload");
    expect(requestToUrl(base, "https://x.app")).not.toContain("b=");
  });
  it("ignores b= for another request, and garbage values", async () => {
    const { requestToUrl, requestFromUrl, blockFor } = await import("./payload");
    const params = new URL(requestToUrl(base, "https://x.app", "", 5n)).searchParams;
    expect(blockFor(params, { ...requestFromUrl(params), id: "0xffffffff" })).toBeNull();
    for (const b of ["", "0", "-5", "1e9", "12abc", "9".repeat(16)]) {
      const p = new URLSearchParams(params); p.set("b", b);
      expect(blockFor(p, requestFromUrl(p))).toBeNull();
    }
  });
});
