import { cleanName } from "./profile";
import { bytesToHex, getAddress, hexToBytes, isAddress } from "viem";

const VERSION = 1;
const VERSION_NAMED = 2; // v1 + [nameLen][name]: the requester's profile name, so a heard request shows who it is from
const NAME_CHIRP_MAX = 16; // bytes; keeps the longest chirp under ~3.5 s
const NETWORK_CODES = ["testnet", "mainnet"];
const NOTE_MAX = 24;
const HEADER = 1 + 1 + 20 + 8 + 4 + 1;

function truncateUtf8(text, max) {
  const enc = new TextEncoder();
  let out = "";
  for (const ch of text) {
    if (enc.encode(out + ch).length > max) break;
    out += ch;
  }
  return enc.encode(out);
}

export function encodeRequest({ network, to, amount, id, note = "", name = "" }) {
  const noteBytes = truncateUtf8(note, NOTE_MAX);
  const nameBytes = truncateUtf8(cleanName(name), NAME_CHIRP_MAX);
  const tail = nameBytes.length ? 1 + nameBytes.length : 0;
  const out = new Uint8Array(HEADER + noteBytes.length + tail);
  const view = new DataView(out.buffer);
  out[0] = tail ? VERSION_NAMED : VERSION;
  out[1] = NETWORK_CODES.indexOf(network);
  out.set(hexToBytes(getAddress(to)), 2);
  view.setBigUint64(22, amount);
  out.set(hexToBytes(id), 30);
  out[34] = noteBytes.length;
  out.set(noteBytes, HEADER);
  if (tail) {
    out[HEADER + noteBytes.length] = nameBytes.length;
    out.set(nameBytes, HEADER + noteBytes.length + 1);
  }
  return out;
}

const utf8 = (bytes) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
};

export function decodeRequest(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < HEADER) return null;
  const named = bytes[0] === VERSION_NAMED;
  if (bytes[0] !== VERSION && !named) return null;
  const network = NETWORK_CODES[bytes[1]];
  const noteLen = bytes[34];
  const noteEnd = HEADER + noteLen;
  const nameLen = named ? bytes[noteEnd] : 0;
  if (!network || noteLen > NOTE_MAX || nameLen > NAME_CHIRP_MAX || (named && !nameLen)) return null;
  if (bytes.length !== noteEnd + (named ? 1 + nameLen : 0)) return null;
  const to = bytesToHex(bytes.slice(2, 22));
  const amount = new DataView(bytes.buffer, bytes.byteOffset).getBigUint64(22);
  if (!isAddress(to) || amount === 0n) return null;
  const note = utf8(bytes.slice(HEADER, noteEnd));
  const rawName = named ? utf8(bytes.slice(noteEnd + 1)) : "";
  if (note === null || rawName === null) return null;
  const req = { network, to: getAddress(to), amount, id: bytesToHex(bytes.slice(30, 34)), note };
  const name = cleanName(rawName);
  return name ? { ...req, name } : req;
}

export const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function fromBase64Url(text) {
  try {
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

// block: the Arc block the request was made at (b=), so the already-paid check knows where to start looking.
export function requestToUrl(req, origin, name = "", block = null) {
  const n = cleanName(name);
  const b = typeof block === "bigint" && block > 0n ? `&b=${block}` : "";
  return `${origin}/pay?r=${toBase64Url(encodeRequest({ ...req, name: "" }))}${n ? `&n=${encodeURIComponent(n)}` : ""}${b}`;
}

// The link's creation block, only for the link's own request. A wrong b= can only make the check look in the wrong
// place; it never marks anything paid.
export function blockFor(searchParams, req) {
  const b = searchParams.get("b");
  if (!b || !/^[1-9]\d{0,14}$/.test(b) || !nameForMatch(searchParams, req)) return null;
  return BigInt(b);
}

// The requester's display name from a link. Set by the requester, so never proof of who they are.
export const nameFromUrl = (searchParams) => cleanName(searchParams.get("n"));

export function requestFromUrl(searchParams) {
  const r = searchParams.get("r");
  return r ? decodeRequest(fromBase64Url(r)) : null;
}

export function newRequestId() {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(4)));
}

// The link's name belongs to the link's request only, never to a request heard or scanned later.
function nameForMatch(searchParams, req) {
  const linked = requestFromUrl(searchParams);
  return !!(req && linked && linked.id === req.id && linked.to.toLowerCase() === req.to.toLowerCase() && linked.amount === req.amount);
}

export function nameFor(searchParams, req) {
  return nameForMatch(searchParams, req) ? nameFromUrl(searchParams) : "";
}

// Who the payer is paying, for display only: the name heard with the request wins, else the link's.
export const payeeName = (searchParams, req) => req?.name || nameFor(searchParams, req);
