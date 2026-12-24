"use client";
import { Suspense, useState } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { useRouter, useSearchParams } from "next/navigation";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { erc20Abi } from "viem";
import { ShieldCheck } from "lucide-react";
import { ARC_USDC } from "@/lib/chains";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { dueInPast, localDay } from "@/lib/invoice";
import { TERMS_MAX_BYTES, dueDateToChain, escrowUrl, hireFromUrl, maxDueDay, nextFundStep, parseFreelancer } from "@/lib/escrow";
import { escrowError } from "@/lib/escrowError";
import { useCreateEscrow } from "@/hooks/useCreateEscrow";
import { useEscrowDeals } from "@/hooks/useEscrowDeals";
import { TermsCount } from "@/components/EscrowInvoiceFields";
import HireLink from "@/components/escrow/HireLink";
import InvoiceList from "@/components/InvoiceList";
import AmountField from "@/components/ui/AmountField";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Steps from "@/components/ui/Steps";

const MODES = [["hire", "Hire & pay"], ["get", "Get hired"]];
const dayEnded = (dueDate) => dueDate <= Date.now() / 1000;
const FIELD = "mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent";

// Escrow: the client creates a deal and locks the USDC on Arc in one step; the freelancer shares a hire link.
function EscrowScreen() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network, setNetwork } = useNetwork();
  const params = useSearchParams();
  const [hire, setHire] = useState(() => hireFromUrl(params)); // the freelancer from a hire link, or null
  const [mode, setMode] = useState("hire");

  return (
    <div>
      <h1 className="text-3xl font-bold">Escrow</h1>
      <p className="mt-1 text-muted">The client&apos;s USDC is locked on Arc until they accept the work.</p>
      <Card className="mt-6">
        {!network.escrow ? (
          <>
            <p className="text-fg">Escrow is on Arc Testnet only for now</p>
            <Button variant="ghost" className="mt-4 w-full" onClick={() => setNetwork("testnet")}>Switch to Arc Testnet</Button>
          </>
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-line p-1" role="tablist" aria-label="Escrow">
              {MODES.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
                  className={`min-h-10 rounded-xl text-sm font-semibold ${mode === id ? "bg-accent text-accent-fg" : "text-muted"}`}>{label}</button>
              ))}
            </div>
            {!address ? (
              <Button className="w-full" onClick={openConnectModal}>Connect wallet to start</Button>
            ) : mode === "hire" ? (
              <HireForm hire={hire} onChange={() => setHire(null)} />
            ) : (
              <HireLink address={address} />
            )}
          </>
        )}
      </Card>
      <InvoiceList me={address} />
    </div>
  );
}

function HireForm({ hire, onChange }) {
  const { address, connector } = useAccount();
  const { network } = useNetwork();
  const router = useRouter();
  const createEscrow = useCreateEscrow();
  const escrowDeals = useEscrowDeals(address);

  const [typed, setTyped] = useState("");
  const [amount, setAmount] = useState("");
  const [terms, setTerms] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  const freelancer = parseFreelancer(hire ? hire.address : typed, address);
  const showFreelancerError = !freelancer.ok && (hire || typed.trim());
  const parsed = parseUsdc(amount);
  const today = localDay();
  const maxDue = maxDueDay();
  const pastDue = dueInPast(due, today);
  const lateDue = due > maxDue;
  const termsBytes = new TextEncoder().encode(terms.trim()).length;

  const usdc = { address: ARC_USDC, abi: erc20Abi, chainId: network.arc.id };
  const wallet = useReadContracts({
    contracts: [{ ...usdc, functionName: "allowance", args: [address, network.escrow] }, { ...usdc, functionName: "balanceOf", args: [address] }],
    query: { enabled: freelancer.ok && parsed.ok && !!address },
  });
  const [allowance, balance] = parsed.ok ? (wallet.data?.map((r) => r.result) ?? []) : [];
  const lockOnly = allowance !== undefined && nextFundStep(allowance, parsed.value) === "lock";
  const short = balance !== undefined && balance < parsed.value;
  const passkey = connector?.id === "circlePasskey";
  const price = parsed.ok ? ` · $${formatUsdc(parsed.value)}` : "";

  const blocked = !freelancer.ok || !parsed.ok || short || !due || pastDue || lateDue || termsBytes < 1 || termsBytes > TERMS_MAX_BYTES;

  async function pay() {
    setError(null);
    const dueDate = dueDateToChain(due);
    if (dayEnded(dueDate)) return setError("That day has already ended (UTC). Pick a later due date.");
    setBusy(true);
    try {
      const id = await createEscrow({ freelancer: freelancer.address, amount: parsed.value, dueDate, terms: terms.trim(), onProgress: setProgress });
      router.push(escrowUrl({ net: network.id, id, name: hire?.name ?? "" }));
      return;
    } catch (e) {
      const text = escrowError(e, "create");
      setError(e?.nothingLocked && !text.includes("No USDC was locked") ? `${text} No USDC was locked.` : text);
      escrowDeals.refresh();
      wallet.refetch();
    }
    setBusy(false);
    setProgress(null);
  }

  const steps =
    busy && progress?.total === 2
      ? [
          { label: "Approve USDC", state: progress.step === 0 ? "active" : "done" },
          { label: "Lock USDC", state: progress.step === 1 ? "active" : "todo" },
        ]
      : null;

  return (
    <>
      {hire ? (
        <div className="rounded-2xl border border-line bg-field p-4">
          <span className="text-sm text-muted">Freelancer</span>
          <div className="mt-2 flex items-start gap-3">
            <Avatar address={hire.address} />
            <div className="min-w-0 flex-1">
              {hire.name && <bdi className="block font-semibold">{hire.name}</bdi>}
              <code className="block break-all font-mono text-sm leading-6 text-fg">{hire.address}</code>
            </div>
            <button onClick={onChange} disabled={busy} className="shrink-0 rounded-xl px-2 py-1 text-sm font-semibold text-accent">Change</button>
          </div>
        </div>
      ) : (
        <label className="block">
          <span className="text-sm text-muted">Freelancer&apos;s wallet address</span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false}
            aria-invalid={!!showFreelancerError} className={`${FIELD} font-mono text-sm`} />
        </label>
      )}
      {showFreelancerError && <p className="mt-2 text-sm text-danger" role="alert">{freelancer.error}</p>}
      <div className="mt-4">
        <AmountField value={amount} onChange={setAmount} />
      </div>
      <p className="mt-4 text-sm text-warn">This is stored on Arc and is public.</p>
      <label className="mt-2 block">
        <span className="text-sm text-muted">Work to be done</span>
        <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={3} placeholder="Logo design, 2 rounds of changes"
          className="mt-2 w-full rounded-2xl border border-line bg-field px-4 py-3 text-fg outline-none focus:border-accent" />
      </label>
      <TermsCount bytes={termsBytes} />
      <label className="mt-4 block">
        <span className="text-sm text-muted">Due date (work must be sent by)</span>
        <input type="date" min={today} max={maxDue} required value={due} aria-invalid={pastDue || lateDue} onChange={(e) => setDue(e.target.value)} className={FIELD} />
        {pastDue && <span className="mt-2 block text-sm text-danger">Due date can&apos;t be in the past. Pick today or later.</span>}
        {lateDue && <span className="mt-2 block text-sm text-danger">Due date can be at most 364 days from today.</span>}
      </label>
      <div className="mt-4 space-y-2 text-sm">
        {short && <p className="text-danger" role="alert">You need ${formatUsdc(parsed.value)} USDC. You have ${formatUsdc(balance)} on Arc.</p>}
        {lockOnly && <p className="text-subtle">USDC is already approved. One more step locks it.</p>}
        {!lockOnly && !passkey && allowance !== undefined && <p className="text-subtle">Two signatures: approve USDC, then lock it.</p>}
      </div>
      <Button className="mt-3 w-full" disabled={blocked} loading={busy} onClick={pay}>
        <ShieldCheck size={18} /> {lockOnly ? "Lock USDC" : "Pay into escrow"}{price}
      </Button>
      {steps && <div className="pt-4"><Steps steps={steps} /></div>}
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    </>
  );
}

export default function EscrowPage() {
  return (
    <Suspense>
      <EscrowScreen />
    </Suspense>
  );
}
