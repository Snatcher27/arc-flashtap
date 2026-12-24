// Pure helpers for the count-up animation.
export function easeOutCubic(t) {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

// Value between from and to at progress t (0..1). Exact `to` once t >= 1.
export function countUpValue(from, to, t) {
  if (t >= 1) return to;
  if (t <= 0) return from;
  const step = BigInt(Math.round(easeOutCubic(t) * 1000));
  return from + ((to - from) * step) / 1000n;
}

// Card tilt in degrees for a pointer at (x, y) inside a width x height box.
export function tiltFor({ x, y, width, height }, max = 6) {
  if (!width || !height) return { rx: 0, ry: 0 };
  const off = (v, size) => Math.min(1, Math.max(-1, (v / size) * 2 - 1));
  // "|| 0" turns -0 into 0.
  return { rx: -off(y, height) * max || 0, ry: off(x, width) * max || 0 };
}

// Runs in <head>: only now may globals.css hide .ft-reveal content before it scrolls in.
export const REVEAL_SCRIPT = `if("IntersectionObserver" in window&&window.matchMedia&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.dataset.reveal="on"`;
