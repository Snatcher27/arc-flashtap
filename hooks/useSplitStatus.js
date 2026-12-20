"use client";
import { useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { assignPayments } from "@/lib/assign";
import { collectPayments } from "@/lib/match";
import { useNetwork } from "@/lib/network";

const POLL_MS = 3000;
const MAX_SPAN = 9_000n;

// Paid status of every share of a split, from on-chain logs. Equal shares paid by plain transfer
// rely on assignPayments: one transfer settles at most one share.
export function useSplitStatus(shares, fromBlock) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const [result, setResult] = useState({ key: null, statuses: new Map() });
  const key = shares?.length ? `${network.id}:${shares.map((s) => s.id).join(",")}` : null;

  useEffect(() => {
    if (!key || fromBlock == null || !client) return;
    const to = shares[0].to;
    let cursor = fromBlock;
    let stopped = false;
    let timer;
    const payments = [];
    async function tick() {
      try {
        const latest = await client.getBlockNumber();
        while (!stopped && cursor <= latest) {
          const end = cursor + MAX_SPAN < latest ? cursor + MAX_SPAN : latest;
          payments.push(...(await collectPayments(client, network, to, cursor, end, { values: shares.map((s) => s.amount) })));
          cursor = end + 1n;
        }
        const statuses = assignPayments(shares, payments);
        if (!stopped) setResult({ key, statuses });
        if (statuses.size === shares.length) return;
      } catch {
        // RPC hiccup: keep the cursor and retry
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [client, network, shares, fromBlock, key]);

  return result.key === key ? result.statuses : new Map();
}
