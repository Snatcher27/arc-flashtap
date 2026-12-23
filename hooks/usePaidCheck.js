"use client";
import { useCallback, useEffect, useState } from "react";
import { usePublicClient } from "wagmi";
import { findPaid } from "@/lib/match";
import { errorReason } from "@/lib/errorReason";
import { useNetwork } from "@/lib/network";

// Before paying a request, look on Arc for proof it was already paid (Gateway id or tagged transfer).
// status: "checking" | "paid" | "clear" | "unknown" (RPC failed: the screen warns and offers Check again)
export function usePaidCheck(req, from = null) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const [attempt, setAttempt] = useState(0);
  const key = req && req.network === network.id ? `${network.id}:${req.id}:${req.to}:${req.amount}:${from ?? ""}:${attempt}` : null;
  const [result, setResult] = useState({ key: null, status: "checking", payment: null });
  const [progress, setProgress] = useState({ key: null, value: 0 });
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!key || !client) return;
    let stopped = false;
    (async () => {
      try {
        const latest = await client.getBlockNumber();
        const payment = await findPaid(client, network, req, latest, { from, onProgress: (value) => !stopped && setProgress({ key, value }) });
        if (!stopped) setResult({ key, status: payment ? "paid" : "clear", payment });
      } catch (e) {
        console.error("already-paid check failed", e);
        if (!stopped) setResult({ key, status: "unknown", payment: null, reason: errorReason(e) });
      }
    })();
    return () => {
      stopped = true;
    };
    // req is identified by key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, client, network]);

  if (!key) return { status: "clear", payment: null, retry };
  // progress: 0..1 of the blocks searched so far, for long checks (old links)
  return result.key === key ? { ...result, retry } : { status: "checking", payment: null, retry, progress: progress.key === key ? progress.value : 0 };
}
