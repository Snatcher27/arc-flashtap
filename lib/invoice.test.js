import { describe, expect, it } from "vitest";
import { decodeInvoice, encodeInvoice, invoiceFromUrl, invoiceToUrl } from "./invoice";
import { requestToUrl, toBase64Url } from "./payload";

const raw = (obj) => toBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
const req = { network: "testnet", to: "0x9336e3F0B913C4316Fc75918fDb88aA5e1fe49Dc", amount: 25_000000n, id: "0x0a1b2c3d", note: "Logo" };

describe("invoice codec", () => {
  it("round-trips name, purpose and due date", () => {
    const inv = { name: "Anuj Studio", forText: "Logo design, 2 rounds", due: "2026-12-31" };
    expect(decodeInvoice(encodeInvoice(inv))).toEqual(inv);
  });
  it("cuts oversize fields to the caps", () => {
    const out = decodeInvoice(raw({ v: 1, n: "n".repeat(60), f: "f".repeat(200) }));
    expect(out.name).toHaveLength(40);
    expect(out.forText).toHaveLength(140);
  });
  it("rejects garbage, unknown versions and empty names", () => {
    expect(decodeInvoice("%%%")).toBeNull();
    expect(decodeInvoice(raw({ v: 2, n: "x" }))).toBeNull();
    expect(decodeInvoice(raw({ v: 1, n: "  " }))).toBeNull();
    expect(decodeInvoice(null)).toBeNull();
  });
  it("drops a due date that is not YYYY-MM-DD", () => {
    expect(decodeInvoice(encodeInvoice({ name: "A", forText: "", due: "31/12/2026" })).due).toBeUndefined();
  });
  it("keeps emoji and Devanagari", () => {
    const inv = { name: "अनुज 🎨", forText: "लोगो", due: undefined };
    expect(decodeInvoice(encodeInvoice(inv))).toEqual({ name: "अनुज 🎨", forText: "लोगो" });
  });
});

describe("invoice links", () => {
  it("adds i= after the unchanged request link", () => {
    const url = invoiceToUrl(req, { name: "Anuj Studio", forText: "Logo" }, "https://x");
    expect(url.startsWith(requestToUrl(req, "https://x"))).toBe(true);
    expect(url).toContain("&i=");
    expect(invoiceFromUrl(new URL(url).searchParams)).toEqual({ name: "Anuj Studio", forText: "Logo" });
  });
  it("ignores a missing or broken i=", () => {
    expect(invoiceFromUrl(new URLSearchParams("r=abc"))).toBeNull();
    expect(invoiceFromUrl(new URLSearchParams("r=abc&i=%%%"))).toBeNull();
  });
});

import { invoiceFor } from "./invoice";
describe("invoiceFor", () => {
  const url = () => new URL(invoiceToUrl(req, { name: "Anuj Studio" }, "https://x")).searchParams;
  it("shows the link's invoice for the link's own request", () => {
    expect(invoiceFor(url(), req)).toMatchObject({ name: "Anuj Studio" });
  });
  it("never shows it above a different request (heard or scanned later)", () => {
    expect(invoiceFor(url(), { ...req, id: "0xffffffff" })).toBeNull();
    expect(invoiceFor(url(), null)).toBeNull();
  });
});

describe("invoice link creation block", () => {
  it("carries b= next to the invoice", () => {
    const p = new URL(invoiceToUrl(req, { name: "Anuj Studio" }, "https://x", 123n)).searchParams;
    expect(p.get("b")).toBe("123");
    expect(p.get("i")).toBeTruthy();
  });
});

describe("due date", () => {
  it("uses the local calendar day as today", async () => {
    const { localDay } = await import("./invoice");
    expect(localDay(new Date(2026, 11, 3, 23, 30))).toBe("2026-12-03");
    expect(localDay(new Date(2027, 0, 9, 0, 5))).toBe("2027-01-09");
  });
  it("refuses a due date before today, allows today and later, and no date at all", async () => {
    const { dueInPast } = await import("./invoice");
    expect(dueInPast("2020-12-02", "2026-12-23")).toBe(true);
    expect(dueInPast("2026-12-22", "2026-12-23")).toBe(true);
    expect(dueInPast("2026-12-23", "2026-12-23")).toBe(false);
    expect(dueInPast("2027-01-05", "2026-12-23")).toBe(false);
    expect(dueInPast("", "2026-12-23")).toBe(false);
  });
});
