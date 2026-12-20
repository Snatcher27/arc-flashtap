import { keccak256, toBytes } from "viem";

// A 5x5 mirrored grid coloured from the address hash: same address → same picture, hard to fake by name.
export function identicon(address) {
  const h = toBytes(keccak256(toBytes(String(address).toLowerCase())));
  const hue = Math.round((h[0] / 255) * 360);
  const color = hslToHex(hue, 0.62, 0.5);
  const cells = [];
  for (let r = 0; r < 5; r++) {
    const row = [0, 1, 2].map((c) => h[1 + r * 3 + c] % 2 === 0);
    cells.push(row[0], row[1], row[2], row[1], row[0]);
  }
  return { color, cells };
}

function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
