"use client";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useInvoiceStatus } from "@/hooks/useInvoiceStatus";
import { formatUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import Card from "./ui/Card";

// "My invoices": what this browser sent, with on-chain paid status.
export default function InvoiceList({ me }) {
  const { network } = useNetwork();
  const { invoices, statuses, checking, check } = useInvoiceStatus(me);
  if (!me || invoices.length === 0) return null;

  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">My invoices</h2>
        <button onClick={check} disabled={checking} className="flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm text-zinc-300 disabled:opacity-50">
          <RefreshCw size={14} className={checking ? "animate-spin" : ""} /> {checking ? "Checking…" : "Check again"}
        </button>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {invoices.map((x) => {
          const s = statuses.get(x.request.id);
          return (
            <li key={x.request.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{x.invoice?.forText || x.invoice?.name || "Invoice"}</p>
                <p className="text-xs text-zinc-500">{new Date(x.createdAt).toLocaleDateString()}{x.invoice?.due ? ` · due ${x.invoice.due}` : ""}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono">${formatUsdc(x.request.amount)}</p>
                {s ? (
                  <a href={`${network.explorer}/tx/${s.txHash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-green-400">
                    {s.exact ? "Paid" : "Paid · matched by amount"} <ExternalLink size={12} />
                  </a>
                ) : (
                  <p className="text-xs text-zinc-500">Waiting</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
