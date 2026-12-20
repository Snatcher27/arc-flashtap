"use client";
import { useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { findPaid } from "@/lib/match";
import { useNetwork } from "@/lib/network";

// Before paying a request, look on Arc for proof it was already paid (Gateway id or tagged transfer).
// status: "checking" | "paid" | "clear" | "unknown" (RPC failed: paying stays allowed, with a warning)
export function usePaidCheck(req) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const key = req && req.network === network.id ? `${network.id}:${req.id}:${req.to}:${req.amount}` : null;
  const [result, setResult] = useState({ key: null, status: "checking", payment: null });

  useEffect(() => {
    if (!key || !client) return;
    let stopped = false;
    (async () => {
      try {
        const latest = await client.getBlockNumber();
        const payment = await findPaid(client, network, req, latest);
        if (!stopped) setResult({ key, status: payment ? "paid" : "clear", payment });
      } catch {
        if (!stopped) setResult({ key, status: "unknown", payment: null });
      }
    })();
    return () => {
      stopped = true;
    };
    // req is identified by key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, client, network]);

  if (!key) return { status: "clear", payment: null };
  return result.key === key ? result : { status: "checking", payment: null };
}
