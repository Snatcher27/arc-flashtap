// Fetch a public web page as plain text for the AI suggestion. The link comes from a deal on Arc, so anyone could have
// written it: https on the default port only, every hop's host must resolve to public addresses only, at most
// `maxRedirects` redirects, the body is cut at `maxBytes`, and the whole thing gives up after `timeoutMs`.
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

export class SafeFetchError extends Error {}

const fail = (message) => {
  throw new SafeFetchError(message);
};

const defaultLookup = (host) => dnsLookup(host, { all: true });

// [first address, prefix bits] of IPv4 ranges a server must never reach for a user: "this network", private,
// CGNAT, loopback, link-local (cloud metadata), and multicast/reserved/broadcast.
const V4_BLOCKED = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
];

const v4ToInt = (ip) => ip.split(".").reduce((n, part) => n * 256 + Number(part), 0);

function v4Private(ip) {
  const n = v4ToInt(ip);
  return V4_BLOCKED.some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(v4ToInt(base) / 2 ** (32 - bits)));
}

// "::ffff:127.0.0.1" → eight 16-bit groups.
function v6Groups(ip) {
  let s = ip.toLowerCase().split("%")[0];
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = v4ToInt(v4[1]);
    s = s.slice(0, -v4[1].length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, tail] = s.split("::");
  const a = head ? head.split(":") : [];
  const b = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const fill = tail === undefined ? [] : Array(8 - a.length - b.length).fill("0");
  return [...a, ...fill, ...b].map((g) => parseInt(g, 16));
}

function v6Private(ip) {
  const g = v6Groups(ip);
  const v4 = () => `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  if (g.slice(0, 7).every((x) => x === 0)) return g[7] <= 1; // :: and ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return v4Private(v4()); // IPv4-mapped
  if (g.slice(0, 6).every((x) => x === 0)) return v4Private(v4()); // old IPv4-compatible form
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return v4Private(v4()); // NAT64
  if (g[0] === 0x2002) return true; // 6to4: tunnels to an embedded IPv4, refused outright
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo 2001:0::/32, same
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

// True for any address the server must not fetch from. Anything that isn't an IP address counts as unsafe.
export function isPrivateAddress(ip) {
  const kind = isIP(ip);
  if (kind === 4) return v4Private(ip);
  if (kind === 6) return v6Private(ip);
  return true;
}

async function checkUrl(raw, lookup) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail("The work link isn't a valid web address");
  }
  if (url.protocol !== "https:") fail("Only https work links can be read");
  if (url.port !== "") fail("Work links on a non-standard port can't be read");
  if (url.username || url.password) fail("Work links with a password in them can't be read");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses;
  if (isIP(host)) addresses = [host];
  else {
    try {
      addresses = (await lookup(host)).map((a) => a.address);
    } catch {
      fail(`The work link's site (${host}) couldn't be found`);
    }
  }
  if (!addresses.length || addresses.some(isPrivateAddress)) fail("The work link points at a private or local address, so it wasn't read");
  return url;
}

const TEXT_TYPE = /^(text\/|application\/(json|xhtml\+xml|xml)\b)/i;

async function readCapped(res, maxBytes) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const room = maxBytes - bytes;
    const chunk = value.byteLength > room ? value.subarray(0, room) : value;
    bytes += chunk.byteLength;
    text += decoder.decode(chunk, { stream: true });
    if (bytes >= maxBytes) {
      reader.cancel().catch(() => {});
      break;
    }
  }
  return text + decoder.decode();
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// Good enough for a model to read: no scripts or styles, block tags become line breaks, entities decoded.
export function htmlToText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|tr|table|section|article|header|footer|main|nav|blockquote|pre)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n[\s]*/g, "\n")
    .trim();
}

async function run(startUrl, { lookup, fetchImpl, maxBytes, maxRedirects, signal }) {
  let current = startUrl;
  for (let hop = 0; ; hop++) {
    const url = await checkUrl(current, lookup);
    const res = await fetchImpl(url.href, { redirect: "manual", signal, headers: { accept: "text/html, text/plain;q=0.9, */*;q=0.1" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      res.body?.cancel().catch(() => {});
      if (hop >= maxRedirects) fail(`The work link redirects more than ${maxRedirects} times, so it wasn't read`);
      current = new URL(res.headers.get("location"), url).href;
      continue;
    }
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      fail(`The work link answered with an error (${res.status})`);
    }
    const type = res.headers.get("content-type") ?? "";
    if (type && !TEXT_TYPE.test(type)) {
      res.body?.cancel().catch(() => {});
      fail("The work link isn't a text page, so it can't be read");
    }
    const raw = await readCapped(res, maxBytes);
    const html = /html|xml/i.test(type) || (!type && /^\s*</.test(raw));
    return { text: html ? htmlToText(raw) : raw, finalUrl: url.href };
  }
}

export async function safeFetchText(url, { lookup = defaultLookup, fetchImpl = fetch, maxBytes = 200_000, maxRedirects = 3, timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new SafeFetchError("The work link took too long to answer");
      controller.abort(err);
      reject(err);
    }, timeoutMs);
  });
  try {
    return await Promise.race([run(url, { lookup, fetchImpl, maxBytes, maxRedirects, signal: controller.signal }), timeout]);
  } catch (e) {
    if (e instanceof SafeFetchError) throw e;
    if (controller.signal.aborted) throw controller.signal.reason;
    throw new SafeFetchError("The work link couldn't be read");
  } finally {
    clearTimeout(timer);
  }
}
