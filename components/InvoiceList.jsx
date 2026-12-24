"use client";
import Link from "next/link";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useEscrowDeals } from "@/hooks/useEscrowDeals";
import { useInvoiceStatus } from "@/hooks/useInvoiceStatus";
import { escrowUrl, statusLabel } from "@/lib/escrow";
import { formatUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { useProfile } from "@/hooks/useProfile";
import Card from "./ui/Card";
import Reveal from "./ui/Reveal";

// "My invoices": escrow deals from the contract, then what this browser sent, with on-chain paid status.
export default function InvoiceList({ me }) {
  return (
    <>
      <EscrowList me={me} />
      <SentList me={me} />
    </>
  );
}

function EscrowList({ me }) {
  const { network } = useNetwork();
  const { deals, loading, error, refresh } = useEscrowDeals(me);
  const { name } = useProfile();
  if (!deals.length && !error) return null;

  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Escrow</h2>
        <button onClick={refresh} disabled={loading} className="flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm text-muted disabled:opacity-50">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> {loading ? "Checking…" : "Check again"}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">Couldn&apos;t load escrow deals.</p>}
      <ul className="mt-3 divide-y divide-line">
        {deals.map(({ id, deal }, i) => (
          <Reveal as="li" key={id} delay={Math.min(i, 5) * 60} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-mono">${formatUsdc(deal.amount)}</p>
              <p className="text-xs text-subtle">{statusLabel(deal.status)}</p>
            </div>
            <Link href={escrowUrl({ net: network.id, id, name: deal.freelancer.toLowerCase() === me.toLowerCase() ? name : "" })} className="flex min-h-10 shrink-0 items-center px-2 text-sm font-semibold text-accent">
              Open
            </Link>
          </Reveal>
        ))}
      </ul>
    </Card>
  );
}

function SentList({ me }) {
  const { network } = useNetwork();
  const { invoices, statuses, checking, check } = useInvoiceStatus(me);
  if (!me || invoices.length === 0) return null;

  return (
    <Card className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">My invoices</h2>
        <button onClick={check} disabled={checking} className="flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm text-muted disabled:opacity-50">
          <RefreshCw size={14} className={checking ? "animate-spin" : ""} /> {checking ? "Checking…" : "Check again"}
        </button>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {invoices.map((x, i) => {
          const s = statuses.get(x.request.id);
          return (
            <Reveal as="li" key={x.request.id} delay={Math.min(i, 5) * 60} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{x.invoice?.forText || x.invoice?.name || "Invoice"}</p>
                <p className="text-xs text-subtle">{new Date(x.createdAt).toLocaleDateString()}{x.invoice?.due ? ` · due ${x.invoice.due}` : ""}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono">${formatUsdc(x.request.amount)}</p>
                {s ? (
                  <a href={`${network.explorer}/tx/${s.txHash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-success">
                    {s.exact ? "Paid" : "Paid · matched by amount"} <ExternalLink size={12} />
                  </a>
                ) : (
                  <p className="text-xs text-subtle">Waiting</p>
                )}
              </div>
            </Reveal>
          );
        })}
      </ul>
    </Card>
  );
}
