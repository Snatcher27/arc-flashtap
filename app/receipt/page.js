"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createPublicClient, http } from "viem";
import { BadgeCheck, ExternalLink, Printer } from "lucide-react";
import { NETWORKS } from "@/lib/chains";
import { readReceipt } from "@/lib/receipt";
import { invoiceFromUrl } from "@/lib/invoice";
import { formatUsdc } from "@/lib/money";
import InvoiceView from "@/components/InvoiceView";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";

const Row = ({ label, children }) => (
  <div>
    <dt className="text-xs text-zinc-500">{label}</dt>
    <dd className="break-all font-mono text-sm text-zinc-200">{children}</dd>
  </div>
);

function ReceiptScreen() {
  const params = useSearchParams();
  const net = NETWORKS[params.get("net")] ?? null;
  const tx = params.get("tx");
  const valid = !!net && /^0x[0-9a-fA-F]{64}$/.test(tx ?? "");
  const invoice = useMemo(() => invoiceFromUrl(params), [params]);
  const [result, setResult] = useState({ key: null, receipt: null });
  const key = `${net?.id}:${tx}`;

  useEffect(() => {
    if (!valid) return;
    let live = true;
    const client = createPublicClient({ chain: net.arc, transport: http() });
    readReceipt(client, net, tx).then((receipt) => live && setResult({ key, receipt }));
    return () => { live = false; };
  }, [valid, net, tx, key]);

  if (valid && result.key !== key) return <p className="text-center text-zinc-400">Checking Arc…</p>;
  const r = valid ? result.receipt : null;
  if (!r)
    return (
      <Card className="text-center">
        <p className="text-xl font-semibold">Not a FlashTap payment</p>
        <p className="mt-2 text-sm text-zinc-400">This link does not point at a USDC payment on Arc {net ? net.label : ""}.</p>
      </Card>
    );

  const via = r.kind === "gateway" ? `via Circle Gateway (from ${net.sources[r.sourceKey]?.name ?? "another chain"})` : "direct on Arc";
  return (
    <Card className="ft-print">
      <div className="flex items-center gap-2 text-emerald-400">
        <BadgeCheck size={20} /> <span className="text-sm font-semibold">Verified on Arc {net.label}</span>
      </div>
      <p className="mt-3 text-4xl font-bold">${formatUsdc(r.value)} <span className="text-base font-normal text-zinc-400">USDC</span></p>
      <p className="mt-1 text-sm text-zinc-400">{new Date(r.time * 1000).toLocaleString()} · {via}</p>
      <dl className="mt-4 space-y-3">
        <Row label="From">{r.from}</Row>
        <Row label="To">{r.to}</Row>
        <Row label="Transaction">{r.txHash}</Row>
      </dl>
      {invoice && (
        <div className="mt-4">
          <p className="mb-1 text-xs text-zinc-500">From invoice (not on-chain)</p>
          <InvoiceView invoice={invoice} />
        </div>
      )}
      <a href={`${net.explorer}/tx/${r.txHash}`} target="_blank" rel="noreferrer"
        className="ft-no-print mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-accent underline-offset-4 hover:underline">
        View on explorer <ExternalLink size={14} />
      </a>
      <Button variant="secondary" className="ft-no-print mt-3 w-full" onClick={() => window.print()}>
        <Printer size={18} /> Print
      </Button>
    </Card>
  );
}

export default function ReceiptPage() {
  return (
    <Suspense>
      <h1 className="ft-no-print mb-4 text-3xl font-bold">Receipt</h1>
      <ReceiptScreen />
    </Suspense>
  );
}
