import { formatUnits } from "viem";
import { USDC_DECIMALS } from "./chains";

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// Money in today (local calendar day), from activity items ({ dir, value, ts: unix seconds }).
export function todaySummary(items, now) {
  const today = items.filter((i) => i.dir === "in" && sameDay(new Date(i.ts * 1000), now));
  return { total: today.reduce((sum, i) => sum + i.value, 0n), count: today.length };
}

const field = (v) => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

// Plain decimal amounts (no thousands separators) so spreadsheets read them as numbers.
export function toCsv(items) {
  const rows = items.map((i) =>
    [new Date(i.ts * 1000).toISOString(), i.dir, i.counterparty, formatUnits(i.value, USDC_DECIMALS), i.label, i.hash].map(field).join(","),
  );
  return ["date,direction,counterparty,amount_usdc,label,tx_hash", ...rows].map((r) => `${r}\n`).join("");
}
