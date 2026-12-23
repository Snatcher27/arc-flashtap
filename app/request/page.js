"use client";
import { useCallback, useEffect, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { FileText, QrCode } from "lucide-react";
import { decodeRequest, encodeRequest, newRequestId } from "@/lib/payload";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { saveLabel } from "@/lib/activity";
import { useChirpLoop } from "@/hooks/useChirpLoop";
import { useMerchantWatch } from "@/hooks/useMerchantWatch";
import PaidOverlay from "@/components/PaidOverlay";
import RequestCard from "@/components/RequestCard";
import InvoiceView from "@/components/InvoiceView";
import { decodeInvoice, dueInPast, encodeInvoice, localDay } from "@/lib/invoice";
import { saveInvoice } from "@/lib/invoices";
import InvoiceList from "@/components/InvoiceList";
import AmountField from "@/components/ui/AmountField";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { useProfile } from "@/hooks/useProfile";

// Ask someone for USDC: share a link or QR (works across the room or across the world).
export default function RequestPage() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const toast = useToast();
  const profile = useProfile();
  const onChirpError = useCallback(() => toast("Could not play sound. Share the link instead.", "error"), [toast]);
  const loop = useChirpLoop({ onError: onChirpError });

  const [active, setActive] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [mode, setMode] = useState("quick");
  const [inv, setInv] = useState({ name: null, forText: "", due: "" }); // name null = use the profile name
  const invName = inv.name ?? profile.name;
  const live = active && active.request.network === network.id ? active : null;
  const { status, payment } = useMerchantWatch(live?.request, live?.fromBlock);
  const { halt } = loop;
  useEffect(() => {
    if (status !== "paid") return;
    halt();
    saveLabel(address, payment?.txHash, live?.invoice ? "Invoice" : "Request");
  }, [status, halt, address, payment, live?.invoice]);

  const parsed = parseUsdc(amount);
  const today = localDay();
  const pastDue = mode === "invoice" && dueInPast(inv.due, today);

  async function create() {
    setCreating(true);
    try {
      const fromBlock = await client.getBlockNumber();
      const invoice = mode === "invoice" ? decodeInvoice(encodeInvoice({ ...inv, name: invName, due: inv.due || undefined })) : null;
      const payloadNote = invoice ? invoice.forText || invoice.name : note.trim();
      const request = decodeRequest(encodeRequest({ network: network.id, to: address, amount: parsed.value, id: newRequestId(), note: payloadNote }));
      if (invoice) saveInvoice(address, { request, invoice, createdBlock: fromBlock, createdAt: Date.now() });
      setActive({ request, fromBlock, invoice });
    } catch {
      toast("Could not reach Arc. Check your connection and try again.", "error");
    }
    setCreating(false);
  }

  function reset() {
    loop.stop();
    setActive(null);
    setAmount("");
    setNote("");
    setInv({ name: null, forText: "", due: "" });
  }

  if (live && status === "paid") return <PaidOverlay request={live.request} payment={payment} network={network} onNew={reset} />;

  if (live)
    return (
      <Card className="text-center">
        {live.invoice && <InvoiceView invoice={live.invoice} />}
        <p className="text-sm text-muted">{live.invoice ? "Invoice" : "Request"}</p>
        <p className="text-5xl font-bold tracking-tight">${formatUsdc(live.request.amount)}</p>
        {!live.invoice && live.request.note && <p className="mt-1 text-muted">“{live.request.note}”</p>}
        <p className="mb-5 mt-2 text-sm text-subtle">
          {live.invoice
            ? "Send the link to your client. They can pay from any chain via Circle Gateway. This screen turns green when it's paid."
            : "Scan, tap the link, or hear the chirp. This screen turns green when it's paid."}
        </p>
        <RequestCard request={live.request} loop={loop} qrFirst invoice={live.invoice} block={live.fromBlock} />
        <Button variant="ghost" className="mt-3 w-full" onClick={reset}>New request</Button>
      </Card>
    );

  return (
    <div>
      <h1 className="text-3xl font-bold">Request</h1>
      <p className="mt-1 text-muted">Make a link or QR anyone can pay from their Gateway balance or Arc wallet.</p>
      <Card className="mt-6">
        {!address ? (
          <Button className="w-full" onClick={openConnectModal}>Connect wallet to request</Button>
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-line p-1" role="tablist" aria-label="Request type">
              {[["quick", "Quick request"], ["invoice", "Invoice"]].map(([id, label]) => (
                <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
                  className={`min-h-10 rounded-xl text-sm font-semibold ${mode === id ? "bg-accent text-accent-fg" : "text-muted"}`}>{label}</button>
              ))}
            </div>
            <AmountField value={amount} onChange={setAmount} />
            {mode === "quick" ? (
              <label className="mt-4 block">
                <span className="text-sm text-muted">What&apos;s it for? (optional)</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={24} placeholder="Dinner split, rent…"
                  className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
              </label>
            ) : (
              <>
                <label className="mt-4 block">
                  <span className="text-sm text-muted">Your name or business</span>
                  <input value={invName} onChange={(e) => setInv({ ...inv, name: e.target.value })} maxLength={40} placeholder="Anuj Studio"
                    className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
                </label>
                <label className="mt-4 block">
                  <span className="text-sm text-muted">For</span>
                  <textarea value={inv.forText} onChange={(e) => setInv({ ...inv, forText: e.target.value })} maxLength={140} rows={2} placeholder="Logo design, 2 rounds of changes"
                    className="mt-2 w-full rounded-2xl border border-line bg-field px-4 py-3 text-fg outline-none focus:border-accent" />
                </label>
                <label className="mt-4 block">
                  <span className="text-sm text-muted">Due date (optional)</span>
                  <input type="date" min={today} value={inv.due} aria-invalid={pastDue} onChange={(e) => setInv({ ...inv, due: e.target.value })}
                    className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
                  {pastDue && <span className="mt-2 block text-sm text-danger">Due date can&apos;t be in the past. Pick today or later.</span>}
                </label>
              </>
            )}
            <Button className="mt-5 w-full" disabled={!parsed.ok || (mode === "invoice" && !invName.trim()) || pastDue} loading={creating} onClick={create}>
              {mode === "invoice" ? <><FileText size={18} /> Create invoice</> : <><QrCode size={18} /> Create request</>}
            </Button>
          </>
        )}
      </Card>
      <InvoiceList me={address} />
    </div>
  );
}
