import { getAddress, zeroAddress } from "viem";
import { ARC_USDC } from "./chains";

const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

// Normalized transfer: { hash, from, to, value: bigint, ts: unix seconds, logIndex }.
export function fromBlockscout(items) {
  return items
    .filter((i) => same(i.token?.address_hash, ARC_USDC))
    .map((i) => ({
      hash: i.transaction_hash,
      from: getAddress(i.from.hash),
      to: getAddress(i.to.hash),
      value: BigInt(i.total.value),
      ts: Date.parse(i.timestamp) / 1000,
      logIndex: Number(i.log_index),
    }));
}

export function fromLogs(logs, blockTimes) {
  return logs.map((l) => ({
    hash: l.transactionHash,
    from: getAddress(l.args.from),
    to: getAddress(l.args.to),
    value: l.args.value,
    ts: blockTimes[l.blockNumber.toString()],
    logIndex: Number(l.logIndex),
  }));
}

function autoLabel(t, dir, net) {
  if (dir === "in" && same(t.from, zeroAddress)) return "Gateway"; // Gateway mints arrive from 0x0
  if (dir === "out" && net?.gatewayWallet && same(t.to, net.gatewayWallet)) return "Gateway deposit";
  return null;
}

export function toActivity(transfers, me, labels = {}, net = null) {
  const seen = new Set();
  const out = [];
  for (const t of transfers) {
    const key = `${t.hash}:${t.logIndex}`;
    const isIn = same(t.to, me);
    const isOut = same(t.from, me);
    if (seen.has(key) || (!isIn && !isOut)) continue;
    seen.add(key);
    const dir = isOut ? "out" : "in";
    out.push({
      hash: t.hash,
      logIndex: t.logIndex,
      dir,
      counterparty: dir === "out" ? t.to : t.from,
      value: t.value,
      ts: t.ts,
      label: labels[t.hash] ?? autoLabel(t, dir, net),
    });
  }
  return out.sort((a, b) => b.ts - a.ts);
}

// Local labels (what the chain can't tell: "Sound Pay", "Direct", "Bridge").
const EVENT = "flashtap:labels";
export const labelsKey = (me) => `flashtap:labels:${me.toLowerCase()}`;

export function loadLabels(me) {
  try {
    return JSON.parse(localStorage.getItem(labelsKey(me))) ?? {};
  } catch {
    return {};
  }
}

export function saveLabel(me, hash, label) {
  if (!me || !hash) return;
  localStorage.setItem(labelsKey(me), JSON.stringify({ ...loadLabels(me), [hash]: label }));
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeLabels(cb) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
