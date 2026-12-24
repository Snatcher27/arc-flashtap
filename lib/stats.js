import { decodeEventLog, erc20Abi, getAddress } from "viem";
import { ARC_USDC } from "./chains";
import { gatewayMinterAbi } from "./abis";
import { tagsIn } from "./tag";
import { formatUsdc } from "./money";

// Public usage numbers for /stats. The app reports a payment's transaction hash; the server reads that transaction on Arc
// and counts it only if it is a real payment: a USDC transfer carrying a FlashTap tag, or a Circle Gateway mint.

export const VIAS = ["gateway", "wallet", "passkey"];
export const SOURCES = ["chirp", "qr", "link", "other"];
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

function decoded(abi, log) {
  try {
    return decodeEventLog({ abi, data: log.data, topics: log.topics });
  } catch {
    return null;
  }
}

export function classifyPayment(net, tx, receipt) {
  if (!tx || receipt?.status !== "success") return null;
  for (const log of receipt.logs ?? []) {
    if (!same(log.address, net.gatewayMinter)) continue;
    const ev = decoded(gatewayMinterAbi, log);
    if (ev?.eventName === "AttestationUsed") return { via: "gateway", amount: ev.args.value, to: getAddress(ev.args.recipient) };
  }
  if (tagsIn(tx.input).length === 0) return null;
  // The payment is the largest USDC transfer; a passkey operation may also move a small gas fee.
  let best = null;
  for (const log of receipt.logs ?? []) {
    if (!same(log.address, ARC_USDC)) continue;
    const ev = decoded(erc20Abi, log);
    if (ev?.eventName === "Transfer" && (!best || ev.args.value > best.value)) best = ev.args;
  }
  if (!best) return null;
  return { via: same(tx.to, ARC_USDC) ? "wallet" : "passkey", amount: best.value, to: getAddress(best.to) };
}

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

export function recordCommands(net, { hash, via, source, amount, to, at }) {
  const k = `ft:${net}:`;
  return [
    ["HINCRBY", `${k}totals`, "count", 1],
    ["HINCRBY", `${k}totals`, "micro", amount.toString()],
    ["HINCRBY", `${k}totals`, `via:${via}`, 1],
    ["HINCRBY", `${k}totals`, `source:${source}`, 1],
    ["HINCRBY", `${k}days`, day(at), 1],
    ["LPUSH", `${k}recent`, JSON.stringify({ hash, via, source, amount: amount.toString(), to, at })],
    ["LTRIM", `${k}recent`, 0, 19],
  ];
}

const pairs = (arr) => {
  const out = {};
  for (let i = 0; i + 1 < (arr?.length ?? 0); i += 2) out[arr[i]] = arr[i + 1];
  return out;
};

export function summarize(totalsReply, daysReply, recentReply, today) {
  const t = pairs(totalsReply);
  const d = pairs(daysReply);
  const n = (v) => Number(v ?? 0) || 0;
  const days = [];
  const end = Date.parse(`${today}T00:00:00Z`);
  for (let i = 13; i >= 0; i--) {
    const key = day(end - i * 86_400_000);
    days.push({ day: key, count: n(d[key]) });
  }
  const recent = [];
  for (const raw of recentReply ?? []) {
    try {
      const r = JSON.parse(raw);
      recent.push({ ...r, amount: BigInt(r.amount) });
    } catch {
      // skip a bad entry
    }
  }
  return {
    count: n(t.count),
    volume: BigInt(t.micro ?? 0),
    via: Object.fromEntries(VIAS.map((v) => [v, n(t[`via:${v}`])])),
    source: Object.fromEntries(SOURCES.map((s) => [s, n(t[`source:${s}`])])),
    days,
    recent,
  };
}

function ago(ms) {
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (ms < 60_000) return "just now";
  if (ms < 3_600_000) return plural(Math.floor(ms / 60_000), "minute");
  if (ms < 86_400_000) return plural(Math.floor(ms / 3_600_000), "hour");
  return plural(Math.floor(ms / 86_400_000), "day");
}

// The landing page's live line. null until there is at least one payment, so the page never shows "0 payments".
export function liveLine(summary, now = Date.now()) {
  if (!summary?.count) return null;
  const at = summary.recent?.[0]?.at;
  return {
    payments: `${summary.count} payment${summary.count === 1 ? "" : "s"}`,
    paid: `$${formatUsdc(summary.volume)} USDC paid`,
    last: at ? `last one ${ago(Math.max(0, now - at))}` : null,
  };
}
