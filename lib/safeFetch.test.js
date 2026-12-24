import { describe, expect, it, vi } from "vitest";
import { htmlToText, isPrivateAddress, safeFetchText } from "./safeFetch";

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const page = (body, headers = { "content-type": "text/html; charset=utf-8" }) => new Response(body, { status: 200, headers });
const redirect = (location) => new Response(null, { status: 302, headers: { location } });

describe("safeFetchText", () => {
  it("refuses http", async () => {
    const fetchImpl = vi.fn();
    await expect(safeFetchText("http://example.com/work", { lookup: publicLookup, fetchImpl })).rejects.toThrow(/https/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses a port other than 443", async () => {
    const fetchImpl = vi.fn();
    await expect(safeFetchText("https://example.com:8443/", { lookup: publicLookup, fetchImpl })).rejects.toThrow(/port/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses a host that resolves to 10.0.0.5", async () => {
    const fetchImpl = vi.fn();
    const lookup = async () => [{ address: "10.0.0.5", family: 4 }];
    await expect(safeFetchText("https://intranet.example.com/", { lookup, fetchImpl })).rejects.toThrow(/private/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses a host when any one of its addresses is private", async () => {
    const lookup = async () => [{ address: "93.184.216.34", family: 4 }, { address: "fd00::1", family: 6 }];
    await expect(safeFetchText("https://mixed.example.com/", { lookup, fetchImpl: vi.fn() })).rejects.toThrow(/private/);
  });

  it("refuses a literal private IP without a lookup", async () => {
    const lookup = vi.fn(publicLookup);
    await expect(safeFetchText("https://127.0.0.1/", { lookup, fetchImpl: vi.fn() })).rejects.toThrow(/private/);
    await expect(safeFetchText("https://[::1]/", { lookup, fetchImpl: vi.fn() })).rejects.toThrow(/private/);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("refuses a redirect into 127.0.0.1", async () => {
    const fetchImpl = vi.fn(async () => redirect("https://127.0.0.1/admin"));
    await expect(safeFetchText("https://example.com/work", { lookup: publicLookup, fetchImpl })).rejects.toThrow(/private/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("checks the host of every redirect hop", async () => {
    const lookup = vi.fn(async (host) => [{ address: host === "evil.example.com" ? "169.254.169.254" : "93.184.216.34", family: 4 }]);
    const fetchImpl = vi.fn(async () => redirect("https://evil.example.com/latest/meta-data"));
    await expect(safeFetchText("https://example.com/", { lookup, fetchImpl })).rejects.toThrow(/private/);
    expect(lookup).toHaveBeenCalledWith("evil.example.com");
  });

  it("follows a relative redirect and returns the final URL", async () => {
    const fetchImpl = vi.fn(async (url) => (url.endsWith("/old") ? redirect("/new") : page("<p>Done</p>")));
    const out = await safeFetchText("https://example.com/old", { lookup: publicLookup, fetchImpl });
    expect(out).toEqual({ text: "Done", finalUrl: "https://example.com/new" });
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("stops after 3 redirects", async () => {
    let n = 0;
    const fetchImpl = vi.fn(async () => redirect(`https://example.com/${++n}`));
    await expect(safeFetchText("https://example.com/0", { lookup: publicLookup, fetchImpl })).rejects.toThrow(/redirect/);
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("cuts at 200 KB", async () => {
    const big = "a".repeat(300_000);
    const fetchImpl = async () => page(big, { "content-type": "text/plain" });
    const { text } = await safeFetchText("https://example.com/big.txt", { lookup: publicLookup, fetchImpl });
    expect(text.length).toBe(200_000);
  });

  it("refuses a file that isn't text", async () => {
    const fetchImpl = async () => page("PK\u0003\u0004", { "content-type": "application/zip" });
    await expect(safeFetchText("https://example.com/w.zip", { lookup: publicLookup, fetchImpl })).rejects.toThrow(/text/);
  });

  it("refuses an error page", async () => {
    const fetchImpl = async () => new Response("nope", { status: 404 });
    await expect(safeFetchText("https://example.com/gone", { lookup: publicLookup, fetchImpl })).rejects.toThrow(/404/);
  });

  it("times out", async () => {
    const fetchImpl = (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    const start = Date.now();
    await expect(safeFetchText("https://example.com/slow", { lookup: publicLookup, fetchImpl, timeoutMs: 50 })).rejects.toThrow(/too long/);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it("times out even if fetch ignores the abort signal", async () => {
    const fetchImpl = () => new Promise(() => {});
    await expect(safeFetchText("https://example.com/stuck", { lookup: publicLookup, fetchImpl, timeoutMs: 50 })).rejects.toThrow(/too long/);
  });
});

describe("isPrivateAddress", () => {
  it.each([
    "10.0.0.5", "127.0.0.1", "0.0.0.0", "0.1.2.3", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "100.64.0.1", "100.127.255.255", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:7f00:1", "::ffff:a9fe:a9fe", "64:ff9b::a00:1",
    "2002:7f00:1::1", "2002:a00:1::", "2002:5db8:d822::1", "2001::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2",
  ])("%s is private", (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(["93.184.216.34", "8.8.8.8", "100.63.255.255", "100.128.0.1", "172.32.0.1", "2606:4700::1111", "::ffff:8.8.8.8", "2001:db9::1", "2001:4860::8888"])(
    "%s is public",
    (ip) => expect(isPrivateAddress(ip)).toBe(false),
  );

  it("treats something that isn't an IP as unsafe", () => expect(isPrivateAddress("not-an-ip")).toBe(true));
});

describe("htmlToText", () => {
  it("drops scripts, styles and tags and decodes entities", () => {
    const html = "<html><head><style>p{}</style><script>alert(1)</script></head><body><h1>Logo&nbsp;v2</h1><p>Tom &amp; Jerry&#39;s &lt;3</p></body></html>";
    expect(htmlToText(html)).toBe("Logo v2\nTom & Jerry's <3");
  });
});
