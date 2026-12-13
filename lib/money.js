import { USDC_DECIMALS } from "./chains";

const MAX_UINT64 = 2n ** 64n - 1n;
const SCALE = 10n ** BigInt(USDC_DECIMALS);

export function parseUsdc(text) {
  const s = String(text ?? "").trim();
  if (!/^\d*\.?\d*$/.test(s) || s === "" || s === ".") return { ok: false, error: "enter an amount like 5 or 2.50" };
  const [whole, frac = ""] = s.split(".");
  if (frac.length > USDC_DECIMALS) return { ok: false, error: "max 6 decimals" };
  const value = BigInt(whole || "0") * SCALE + BigInt(frac.padEnd(USDC_DECIMALS, "0") || "0");
  if (value === 0n) return { ok: false, error: "must be more than 0" };
  if (value > MAX_UINT64) return { ok: false, error: "amount too large" };
  return { ok: true, value };
}

export function formatUsdc(value) {
  const whole = value / SCALE;
  let frac = (value % SCALE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  if (frac.length < 2) frac = frac.padEnd(2, "0");
  return `${whole.toLocaleString("en-US")}.${frac}`;
}
