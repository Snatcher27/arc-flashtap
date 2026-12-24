"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import Link from "next/link";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { ShieldCheck } from "lucide-react";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import RequestCard from "@/components/RequestCard";
import InvoiceView from "@/components/InvoiceView";
import { dueInPast, localDay } from "@/lib/invoice";
import { TERMS_MAX_BYTES, dueDateToChain, escrowUrl, maxDueDay } from "@/lib/escrow";
import { errorReason } from "@/lib/errorReason";
import { useCreateEscrow } from "@/hooks/useCreateEscrow";
import { useEscrowDeals } from "@/hooks/useEscrowDeals";
import { TermsCount } from "@/components/EscrowInvoiceFields";
import InvoiceList from "@/components/InvoiceList";
import AmountField from "@/components/ui/AmountField";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { useProfile } from "@/hooks/useProfile";

// Escrow invoices: the client's USDC is locked on Arc until the work is accepted, or as the escrow rules say.
export default function EscrowPage() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network, setNetwork } = useNetwork();
  const toast = useToast();
  const profile = useProfile();

  const [amount, setAmount] = useState("");
  const [creating, setCreating] = useState(false);
  const [inv, setInv] = useState({ name: null, forText: "", due: "" }); // name null = use the profile name
  const invName = inv.name ?? profile.name;
  const [created, setCreated] = useState(null);
  const createEscrow = useCreateEscrow();
  const escrowDeals = useEscrowDeals(address);
  const live = created && created.net === network.id ? created : null;

  const parsed = parseUsdc(amount);
  const today = localDay();
  const maxDue = maxDueDay();
  const pastDue = dueInPast(inv.due, today);
  const lateDue = inv.due > maxDue;
  const termsBytes = new TextEncoder().encode(inv.forText.trim()).length;
  const blocked = !parsed.ok || !inv.due || pastDue || lateDue || termsBytes < 1 || termsBytes > TERMS_MAX_BYTES;

  async function create() {
    const dueDate = dueDateToChain(inv.due);
    if (dueDate <= Date.now() / 1000) return toast("That day has already ended (UTC). Pick a later due date.", "error");
    setCreating(true);
    const terms = inv.forText.trim();
    const name = invName.trim();
    try {
      const id = await createEscrow({ amount: parsed.value, dueDate, terms });
      const url = escrowUrl({ net: network.id, id, origin: window.location.origin, name });
      setCreated({ net: network.id, id, url, amount: parsed.value, invoice: { name, forText: terms, due: inv.due } });
      escrowDeals.refresh();
    } catch (e) {
      toast(errorReason(e), "error");
      escrowDeals.refresh();
    }
    setCreating(false);
  }

  function reset() {
    setCreated(null);
    setAmount("");
    setInv({ name: null, forText: "", due: "" });
  }

  if (live)
    return (
      <Card className="text-center">
        <InvoiceView invoice={live.invoice} />
        <p className="text-sm text-muted">Escrow invoice</p>
        <p className="text-5xl font-bold tracking-tight">${formatUsdc(live.amount)}</p>
        <p className="mb-5 mt-2 text-sm text-subtle">
          Send the link to your client. Their USDC is locked on Arc until it is released to you, or as the escrow rules say.
        </p>
        <RequestCard qrFirst invoice={live.invoice} link={live.url} />
        <Link href={escrowUrl({ net: live.net, id: live.id, name: live.invoice.name })} className="mt-3 flex min-h-12 items-center justify-center text-sm font-semibold text-accent">
          Open escrow page
        </Link>
        <Button variant="ghost" className="w-full" onClick={reset}>New escrow invoice</Button>
      </Card>
    );

  return (
    <div>
      <h1 className="text-3xl font-bold">Escrow</h1>
      <p className="mt-1 text-muted">Get paid for work safely. Your client&apos;s USDC is locked on Arc until they accept the work.</p>
      <Card className="mt-6">
        {!network.escrow ? (
          <>
            <p className="text-fg">Escrow is on Arc Testnet only for now</p>
            <Button variant="ghost" className="mt-4 w-full" onClick={() => setNetwork("testnet")}>Switch to Arc Testnet</Button>
          </>
        ) : !address ? (
          <Button className="w-full" onClick={openConnectModal}>Connect wallet to start</Button>
        ) : (
          <>
            <AmountField value={amount} onChange={setAmount} />
            <label className="mt-4 block">
              <span className="text-sm text-muted">Your name or business</span>
              <input value={invName} onChange={(e) => setInv({ ...inv, name: e.target.value })} maxLength={40} placeholder="Anuj Studio"
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
            </label>
            <p className="mt-4 text-sm text-warn">This is stored on Arc and is public.</p>
            <label className="mt-2 block">
              <span className="text-sm text-muted">Work you will do</span>
              <textarea value={inv.forText} onChange={(e) => setInv({ ...inv, forText: e.target.value })} rows={3} placeholder="Logo design, 2 rounds of changes"
                className="mt-2 w-full rounded-2xl border border-line bg-field px-4 py-3 text-fg outline-none focus:border-accent" />
            </label>
            <TermsCount bytes={termsBytes} />
            <label className="mt-4 block">
              <span className="text-sm text-muted">Due date (work must be sent by)</span>
              <input type="date" min={today} max={maxDue} required value={inv.due} aria-invalid={pastDue || lateDue} onChange={(e) => setInv({ ...inv, due: e.target.value })}
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
              {pastDue && <span className="mt-2 block text-sm text-danger">Due date can&apos;t be in the past. Pick today or later.</span>}
              {lateDue && <span className="mt-2 block text-sm text-danger">Due date can be at most 364 days from today.</span>}
            </label>
            <Button className="mt-5 w-full" disabled={blocked} loading={creating} onClick={create}>
              <ShieldCheck size={18} /> Create escrow invoice
            </Button>
          </>
        )}
      </Card>
      <InvoiceList me={address} />
    </div>
  );
}
