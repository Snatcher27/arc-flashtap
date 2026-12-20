import { cleanName } from "./profile";
import { bytesToHex, getAddress, hexToBytes, isAddress } from "viem";

const VERSION = 1;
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

export function encodeRequest({ network, to, amount, id, note = "" }) {
  const noteBytes = truncateUtf8(note, NOTE_MAX);
  const out = new Uint8Array(HEADER + noteBytes.length);
  const view = new DataView(out.buffer);
  out[0] = VERSION;
  out[1] = NETWORK_CODES.indexOf(network);
  out.set(hexToBytes(getAddress(to)), 2);
  view.setBigUint64(22, amount);
  out.set(hexToBytes(id), 30);
  out[34] = noteBytes.length;
  out.set(noteBytes, HEADER);
  return out;
}

export function decodeRequest(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < HEADER) return null;
  if (bytes[0] !== VERSION) return null;
  const network = NETWORK_CODES[bytes[1]];
  const noteLen = bytes[34];
  if (!network || noteLen > NOTE_MAX || bytes.length !== HEADER + noteLen) return null;
  const to = bytesToHex(bytes.slice(2, 22));
  const amount = new DataView(bytes.buffer, bytes.byteOffset).getBigUint64(22);
  if (!isAddress(to) || amount === 0n) return null;
  let note;
  try {
    note = new TextDecoder("utf-8", { fatal: true }).decode(bytes.slice(HEADER));
  } catch {
    return null;
  }
  return { network, to: getAddress(to), amount, id: bytesToHex(bytes.slice(30, 34)), note };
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

export function requestToUrl(req, origin, name = "") {
  const n = cleanName(name);
  return `${origin}/pay?r=${toBase64Url(encodeRequest(req))}${n ? `&n=${encodeURIComponent(n)}` : ""}`;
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
export function nameFor(searchParams, req) {
  const linked = requestFromUrl(searchParams);
  const same = req && linked && linked.id === req.id && linked.to.toLowerCase() === req.to.toLowerCase() && linked.amount === req.amount;
  return same ? nameFromUrl(searchParams) : "";
}
