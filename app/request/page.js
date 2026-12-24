"use client";
import { Suspense, useState } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { erc20Abi } from "viem";
import { ShieldCheck } from "lucide-react";
import { ARC_USDC } from "@/lib/chains";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { dueInPast, localDay } from "@/lib/invoice";
import { TERMS_MAX_BYTES, dueDateToChain, escrowUrl, hireFromUrl, maxDueDay, needUsdc, nextFundStep, parseFreelancer } from "@/lib/escrow";
import { escrowError } from "@/lib/escrowError";
import { IDLE, clearDoneFor, clearErrorFor, getPending, pendingFor, setErrorFor, setPending } from "@/lib/escrowPending";
import { useCreateEscrow } from "@/hooks/useCreateEscrow";
import { useEscrowPending } from "@/hooks/useEscrowPending";
import { useEscrowDeals } from "@/hooks/useEscrowDeals";
import { GAS_RESERVE } from "@/hooks/usePay";
import { TermsCount } from "@/components/EscrowInvoiceFields";
import HireLink from "@/components/escrow/HireLink";
import InvoiceList from "@/components/InvoiceList";
import AmountField from "@/components/ui/AmountField";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Highlight from "@/components/ui/Highlight";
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
  // A payment in flight keeps its form: no tab change, and a network change doesn't unmount it mid-send.
  const { busy, done } = pendingFor(useEscrowPending(), address);

  return (
    <div>
      <h1 className="text-3xl font-display font-extrabold"><Highlight>Escrow</Highlight></h1>
      <p className="mt-1 text-muted">The client&apos;s USDC is locked on Arc until they accept the work.</p>
      <Card className="mt-6">
        {!network.escrow && !busy ? (
          <>
            <p className="text-fg">Escrow is on Arc Testnet only for now</p>
            <Button variant="ghost" className="mt-4 w-full" onClick={() => setNetwork("testnet")}>Switch to Arc Testnet</Button>
          </>
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-line p-1" role="tablist" aria-label="Escrow">
              {MODES.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={mode === id} disabled={busy} onClick={() => setMode(id)}
                  className={`min-h-10 disabled:opacity-50 rounded-xl text-sm font-semibold ${mode === id ? "bg-accent text-accent-fg" : "text-muted"}`}>{label}</button>
              ))}
            </div>
            {!address ? (
              <Button className="w-full" onClick={openConnectModal}>Connect wallet to start</Button>
            ) : mode === "hire" && done ? (
              <PaidCard done={done} onOpen={() => clearDoneFor(address)} onAnother={() => { setPending(IDLE); setHire(null); }} />
            ) : mode === "hire" ? (
              <HireForm key={address} hire={hire} onChange={() => setHire(null)} />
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

// After a deal is paid the form doesn't come back on its own, so a second press can't pay twice.
function PaidCard({ done, onOpen, onAnother }) {
  return (
    <div className="rounded-2xl border border-line bg-field p-4 text-center">
      <p className="font-semibold text-fg">Deal #{done.id} is paid into escrow.</p>
      <Link href={done.url} onClick={onOpen} className="mt-3 flex min-h-12 items-center justify-center rounded-2xl bg-brand font-semibold text-brand-fg hover:brightness-95">Open deal</Link>
      <Button variant="ghost" className="mt-2 w-full" onClick={onAnother}>Hire someone else</Button>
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
  // Lives outside the form, so it survives the form unmounting mid-payment.
  const { busy, progress, error } = pendingFor(useEscrowPending(), address);
  const setError = (text) => setErrorFor(address, text);
  // Only this wallet's own error is ever cleared, and clearing never changes whose result the store holds.
  const clearError = () => {
    if (!busy && error) clearErrorFor(address);
  };
  const edit = (set) => (value) => {
    clearError();
    set(value);
  };

  const freelancer = parseFreelancer(hire ? hire.address : typed, address);
  const showFreelancerError = !freelancer.ok && (hire || typed.trim());
  const parsed = parseUsdc(amount);
  const today = localDay();
  const maxDue = maxDueDay();
  const pastDue = dueInPast(due, today);
  const lateDue = due > maxDue;
  const termsBytes = new TextEncoder().encode(terms.trim()).length;

  const usdc = { address: ARC_USDC, abi: erc20Abi, chainId: network.arc.id };
  const reading = freelancer.ok && parsed.ok && !!address;
  const wallet = useReadContracts({
    contracts: [{ ...usdc, functionName: "allowance", args: [address, network.escrow] }, { ...usdc, functionName: "balanceOf", args: [address] }],
    query: { enabled: reading },
  });
  // Pay only on a known balance and allowance: until both read, the button stays off.
  const loaded = reading && !!wallet.data && wallet.data.every((r) => r.status === "success");
  const readFailed = reading && !loaded && (wallet.isError || (!!wallet.data && !wallet.isFetching));
  const checking = reading && !loaded && !readFailed;
  const [allowance, balance] = loaded ? wallet.data.map((r) => r.result) : [];
  const lockOnly = loaded && nextFundStep(allowance, parsed.value) === "lock";
  const passkey = connector?.id === "circlePasskey";
  // Browser wallets pay Arc gas in USDC, so they need a little more than the deal amount.
  const short = loaded ? needUsdc(balance, parsed.value, passkey ? 0n : GAS_RESERVE) : null;
  const price = parsed.ok ? ` · $${formatUsdc(parsed.value)}` : "";

  const blocked = !freelancer.ok || !parsed.ok || !loaded || !!short || !due || pastDue || lateDue || termsBytes < 1 || termsBytes > TERMS_MAX_BYTES;

  async function pay() {
    if (getPending().busy) return;
    clearError();
    const dueDate = dueDateToChain(due);
    if (dayEnded(dueDate)) return setError("That day has already ended (UTC). Pick a later due date.");
    setPending({ ...IDLE, busy: true, owner: address });
    try {
      const id = await createEscrow({ freelancer: freelancer.address, amount: parsed.value, dueDate, terms: terms.trim(), onProgress: (progress) => setPending({ progress }) });
      // `done` replaces the form before navigating, so the page never offers this payment again.
      const url = escrowUrl({ net: network.id, id, name: hire?.name ?? "" });
      setPending({ done: { net: network.id, id, url } });
      router.push(url);
    } catch (e) {
      const text = escrowError(e, "create");
      setError(e?.nothingLocked && !text.includes("No USDC was locked") ? `${text} No USDC was locked.` : text);
      escrowDeals.refresh();
      wallet.refetch();
    } finally {
      setPending({ busy: false, progress: null });
    }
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
            <button onClick={() => { clearError(); onChange(); }} disabled={busy} className="shrink-0 rounded-xl px-2 py-1 text-sm font-semibold text-accent">Change</button>
          </div>
        </div>
      ) : (
        <label className="block">
          <span className="text-sm text-muted">Freelancer&apos;s wallet address</span>
          <input value={typed} onChange={(e) => edit(setTyped)(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false}
            aria-invalid={!!showFreelancerError} className={`${FIELD} font-mono text-sm`} />
        </label>
      )}
      {showFreelancerError && <p className="mt-2 text-sm text-danger" role="alert">{freelancer.error}</p>}
      <div className="mt-4">
        <AmountField value={amount} onChange={edit(setAmount)} />
      </div>
      <p className="mt-4 text-sm text-warn">This is stored on Arc and is public.</p>
      <label className="mt-2 block">
        <span className="text-sm text-muted">Work to be done</span>
        <textarea value={terms} onChange={(e) => edit(setTerms)(e.target.value)} rows={3} placeholder="Logo design, 2 rounds of changes"
          className="mt-2 w-full rounded-2xl border border-line bg-field px-4 py-3 text-fg outline-none focus:border-accent" />
      </label>
      <TermsCount bytes={termsBytes} />
      <label className="mt-4 block">
        <span className="text-sm text-muted">Due date (work must be sent by)</span>
        <input type="date" min={today} max={maxDue} required value={due} aria-invalid={pastDue || lateDue} onChange={(e) => edit(setDue)(e.target.value)} className={FIELD} />
        {pastDue && <span className="mt-2 block text-sm text-danger">Due date can&apos;t be in the past. Pick today or later.</span>}
        {due === today && <span className="mt-2 block text-sm text-subtle">Due today: the freelancer has until 23:59 UTC to send the work.</span>}
        {lateDue && <span className="mt-2 block text-sm text-danger">Due date can be at most 364 days from today.</span>}
      </label>
      <div className="mt-4 space-y-2 text-sm">
        {checking && <p className="text-subtle">Checking your balance…</p>}
        {readFailed && (
          <p className="text-danger" role="alert">
            Couldn&apos;t check your balance.{" "}
            <button type="button" onClick={() => wallet.refetch()} className="font-semibold underline">Try again.</button>
          </p>
        )}
        {short && <p className="text-danger" role="alert">{short}</p>}
        {lockOnly && <p className="text-subtle">USDC is already approved. One more step locks it.</p>}
        {loaded && !lockOnly && !passkey && <p className="text-subtle">Two signatures: approve USDC, then lock it.</p>}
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
