"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePublicClient } from "wagmi";
import { assignPayments } from "@/lib/assign";
import { loadInvoices, readInvoicesRaw, subscribeInvoices } from "@/lib/invoices";
import { collectPayments } from "@/lib/match";
import { useNetwork } from "@/lib/network";

const SPAN = 9_000n;
const MAX_BLOCKS = 200_000n;

// Paid / waiting for the invoices this browser created, from on-chain logs only.
export function useInvoiceStatus(me) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const raw = useSyncExternalStore(subscribeInvoices, () => readInvoicesRaw(me), () => null);
  const invoices = useMemo(() => (raw && me ? loadInvoices(me).filter((x) => x.request.network === network.id) : []), [raw, me, network.id]);
  const [result, setResult] = useState({ key: null, statuses: new Map(), checking: false });
  const key = `${network.id}:${raw}`;

  const check = useCallback(async () => {
    if (!client || invoices.length === 0) return;
    setResult((r) => ({ ...r, checking: true }));
    try {
      const latest = await client.getBlockNumber();
      const oldest = invoices.reduce((m, x) => (x.createdBlock < m ? x.createdBlock : m), latest);
      const floor = latest > MAX_BLOCKS ? latest - MAX_BLOCKS : 0n;
      let cursor = oldest > floor ? oldest : floor;
      const payments = [];
      while (cursor <= latest) {
        const end = cursor + SPAN < latest ? cursor + SPAN : latest;
        payments.push(...(await collectPayments(client, network, me, cursor, end, { values: invoices.map((x) => x.request.amount) })));
        cursor = end + 1n;
      }
      const requests = invoices.map((x) => ({ ...x.request, createdBlock: x.createdBlock, createdAt: x.createdAt }));
      setResult({ key, statuses: assignPayments(requests, payments), checking: false });
    } catch {
      setResult((r) => ({ ...r, checking: false }));
    }
  }, [client, invoices, network, me, key]);

  useEffect(() => {
    const t = setTimeout(check, 0);
    return () => clearTimeout(t);
  }, [check]);

  const statuses = result.key === key ? result.statuses : new Map();
  return { invoices, statuses, checking: result.checking, check };
}
