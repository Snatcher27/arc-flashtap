"use client";
import { useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { assignPayments, watchSet } from "@/lib/assign";
import { loadInvoices } from "@/lib/invoices";
import { collectPayments } from "@/lib/match";
import { useNetwork } from "@/lib/network";

const POLL_MS = 2000;
const MAX_SPAN = 9_000n; // Arc RPC answered 10k-block getLogs ranges on both networks (2026-12-13)
const MAX_BACK = 200_000n; // how far back older open invoices are checked

// Watches Arc for the payment of `request`, starting at `fromBlock` (so a reload resumes where it left off).
// Older open invoices to the same address for the same amount are watched too, so a direct transfer
// meant for one of them never turns this screen green (one payment settles one request).
export function useMerchantWatch(request, fromBlock) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const [result, setResult] = useState({ key: null, payment: null });
  const key = request ? `${network.id}:${request.id}` : null;

  useEffect(() => {
    if (!request || fromBlock == null || !client) return;
    const set = watchSet(loadInvoices(request.to), request, fromBlock);
    const oldest = set.reduce((m, r) => (r.createdBlock < m ? r.createdBlock : m), fromBlock);
    const floor = fromBlock > MAX_BACK ? fromBlock - MAX_BACK : 0n;
    let cursor = oldest > floor ? oldest : floor;
    let stopped = false;
    let timer;
    const payments = [];
    async function tick() {
      try {
        const latest = await client.getBlockNumber();
        while (!stopped && cursor <= latest) {
          const to = cursor + MAX_SPAN < latest ? cursor + MAX_SPAN : latest;
          payments.push(...(await collectPayments(client, network, request.to, cursor, to, { values: [request.amount] })));
          cursor = to + 1n;
        }
        const hit = assignPayments(set, payments).get(request.id);
        if (hit) {
          if (!stopped) setResult({ key, payment: { kind: hit.kind, sourceKey: hit.kind === "gateway" ? hit.sourceKey : "arc", txHash: hit.txHash } });
          return;
        }
      } catch {
        // RPC hiccup: keep the cursor and try again next tick
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [client, network, request, fromBlock, key]);

  const payment = result.key === key ? result.payment : null;
  return { status: payment ? "paid" : "waiting", payment };
}
