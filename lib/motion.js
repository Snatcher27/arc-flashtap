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
