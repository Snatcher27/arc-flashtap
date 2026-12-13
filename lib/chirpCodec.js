// ggwave carries 7-bit text and C strings stop at NUL, so bytes travel as base-127 digits in chars 1..127.
const BASE = 127n;

export function packBytes(bytes) {
  // A leading 0x01 keeps leading zero bytes through the big-integer conversion.
  let n = BigInt("0x01" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
  let out = "";
  while (n > 0n) {
    out = String.fromCharCode(Number(n % BASE) + 1) + out;
    n /= BASE;
  }
  return out;
}

export function unpackBytes(text) {
  if (!text) return null;
  let n = 0n;
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c < 1 || c > 127 || ch.length !== 1) return null;
    n = n * BASE + BigInt(c - 1);
  }
  let hex = n.toString(16);
  if (hex.length % 2 !== 0) hex = "0" + hex;
  if (!hex.startsWith("01")) return null;
  return Uint8Array.from(hex.slice(2).match(/../g) ?? [], (h) => parseInt(h, 16));
}
