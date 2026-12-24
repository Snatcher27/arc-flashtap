import { recordCommands, summarize } from "./stats";

// Upstash Redis over its REST API. Vercel's Upstash integration sets KV_REST_API_* (or UPSTASH_REDIS_REST_*).
const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const storeReady = () => !!(url() && token());

async function pipeline(commands) {
  const res = await fetch(`${url()}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Stats store ${res.status}`);
  const out = await res.json();
  const bad = out.find((r) => r.error);
  if (bad) throw new Error(`Stats store: ${bad.error}`);
  return out.map((r) => r.result);
}

// Count a payment once. Returns false if this transaction was already counted.
export async function recordPayment(net, payment) {
  const [first] = await pipeline([["SET", `ft:${net}:tx:${payment.hash.toLowerCase()}`, "1", "NX"]]);
  if (first !== "OK") return false;
  await pipeline(recordCommands(net, payment));
  return true;
}

export async function readStats(net, today) {
  const [totals, days, recent] = await pipeline([
    ["HGETALL", `ft:${net}:totals`],
    ["HGETALL", `ft:${net}:days`],
    ["LRANGE", `ft:${net}:recent`, 0, 9],
  ]);
  return summarize(totals, days, recent, today);
}

// Count one hit on each [key, windowS] pair in one pipeline and return the new counts in order. Each window starts at
// its key's first hit (EXPIRE NX keeps it fixed).
export async function countHits(pairs) {
  const out = await pipeline(pairs.flatMap(([key, windowS]) => [["INCR", key], ["EXPIRE", key, windowS, "NX"]]));
  return pairs.map((_, i) => out[i * 2]);
}
