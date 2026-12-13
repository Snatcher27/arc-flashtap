"use client";
import { useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { scanForPayment } from "@/lib/match";
import { useNetwork } from "@/lib/network";

const POLL_MS = 2000;
const MAX_SPAN = 9_000n; // Arc RPC answered 10k-block getLogs ranges on both networks (2026-12-13)

// Watches Arc for the payment of `request`, starting at `fromBlock` (so a reload resumes where it left off).
export function useMerchantWatch(request, fromBlock) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const [result, setResult] = useState({ key: null, payment: null });
  const key = request ? `${network.id}:${request.id}` : null;

  useEffect(() => {
    if (!request || fromBlock == null || !client) return;
    let cursor = fromBlock;
    let stopped = false;
    let timer;
    async function tick() {
      try {
        const latest = await client.getBlockNumber();
        while (!stopped && cursor <= latest) {
          const to = cursor + MAX_SPAN < latest ? cursor + MAX_SPAN : latest;
          const payment = await scanForPayment(client, network, request, cursor, to);
          if (payment) {
            if (!stopped) setResult({ key, payment });
            return;
          }
          cursor = to + 1n;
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
