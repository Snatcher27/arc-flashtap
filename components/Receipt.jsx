import { CheckCircle2, ExternalLink, Share2 } from "lucide-react";
import { formatUsdc } from "@/lib/money";
import { shortAddress } from "@/lib/format";
import Button from "./ui/Button";
import Card from "./ui/Card";

export default function Receipt({ req, txHash, settledMs, explorer, path, netId, invoiceParam, onDone }) {
  const receiptUrl = `/receipt?net=${netId}&tx=${txHash}${invoiceParam ? `&i=${invoiceParam}` : ""}`;
  return (
    <Card className="ft-pop text-center">
      <CheckCircle2 className="mx-auto text-emerald-400" size={56} />
      <p className="mt-3 text-sm text-zinc-400">Paid</p>
      <p className="text-4xl font-bold">${formatUsdc(req.amount)}</p>
      <p className="mt-1 text-sm text-zinc-400">to {shortAddress(req.to)}{req.note ? ` · ${req.note}` : ""}</p>
      {settledMs != null && (
        <p className="mt-4 inline-block rounded-full bg-accent/15 px-4 py-1 text-sm font-semibold text-accent">
          Settled on Arc in {(settledMs / 1000).toFixed(1)}s
        </p>
      )}
      <p className="mt-2 text-xs text-zinc-500">{path === "gateway" ? "Paid from your Circle Gateway balance" : "Paid from your Arc wallet"}</p>
      <a href={`${explorer}/tx/${txHash}`} target="_blank" rel="noreferrer"
        className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm text-accent underline-offset-4 hover:underline">
        View on explorer <ExternalLink size={14} />
      </a>
      <a href={receiptUrl}
        className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-line text-sm font-semibold text-white hover:border-accent">
        <Share2 size={16} /> Share receipt
      </a>
      <Button className="mt-4 w-full" onClick={onDone}>Done</Button>
    </Card>
  );
}
