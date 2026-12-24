"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Volume2 } from "lucide-react";
import { clearMerchantState, readMerchantRaw, restoreMerchantState, saveMerchantState, subscribeMerchantState } from "@/lib/match";
import { decodeRequest, encodeRequest, newRequestId } from "@/lib/payload";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { saveLabel } from "@/lib/activity";
import { useChirpLoop } from "@/hooks/useChirpLoop";
import { useMerchantWatch } from "@/hooks/useMerchantWatch";
import PaidOverlay from "@/components/PaidOverlay";
import RequestCard from "@/components/RequestCard";
import TodayCard from "@/components/TodayCard";
import AddressView from "@/components/ui/AddressView";
import AmountField from "@/components/ui/AmountField";
import Button from "@/components/ui/Button";
import Highlight from "@/components/ui/Highlight";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

export default function MerchantPage() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const toast = useToast();
  const onChirpError = useCallback(() => toast("Could not play sound. Show the QR instead.", "error"), [toast]);
  const loop = useChirpLoop({ onError: onChirpError });

  const raw = useSyncExternalStore(subscribeMerchantState, readMerchantRaw, () => null);
  const stored = useMemo(() => restoreMerchantState(raw), [raw]);
  const active = stored && stored.request.network === network.id ? stored : null;
  const { status, payment } = useMerchantWatch(active?.request, active?.fromBlock);

  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const { halt } = loop;
  useEffect(() => {
    if (status !== "paid") return;
    halt();
    saveLabel(address, payment?.txHash, "Sound Pay");
  }, [status, halt, address, payment]);

  const parsed = parseUsdc(amount);

  async function create() {
    setCreating(true);
    try {
      const fromBlock = await client.getBlockNumber();
      // Round-trip through the codec so the note shown is exactly the note sent.
      const request = decodeRequest(encodeRequest({ network: network.id, to: address, amount: parsed.value, id: newRequestId(), note: note.trim() }));
      saveMerchantState(request, fromBlock);
      setAmount("");
      setNote("");
      loop.start(request);
    } catch {
      toast("Could not reach Arc. Check your connection and try again.", "error");
    }
    setCreating(false);
  }

  function reset() {
    loop.stop();
    clearMerchantState();
  }

  if (active && status === "paid")
    return <PaidOverlay request={active.request} payment={payment} network={network} onNew={reset} />;

  if (active) {
    const { request } = active;
    return (
      <Card className="text-center">
        <p className="text-sm text-muted">Requesting</p>
        <p className="text-6xl font-bold tracking-tight">${formatUsdc(request.amount)}</p>
        {request.note && <p className="mt-1 text-lg text-muted">“{request.note}”</p>}
        <div className="my-6 flex items-center justify-center gap-3 text-accent" role="status">
          <span className="relative flex h-6 w-6 items-center justify-center" aria-hidden>
            {[0, 0.8, 1.6].map((d) => <span key={d} className="ft-wave absolute h-6 w-6 rounded-full border-2 border-accent/70" style={{ animationDelay: `${d}s` }} />)}
            <span className="h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          Waiting for payment…
        </div>
        <RequestCard request={request} loop={loop} block={active?.fromBlock} />
        <p className="mt-4 text-left text-xs text-subtle">Paying to</p>
        <AddressView address={request.to} />
        <Button variant="ghost" className="mt-3 w-full" onClick={reset}>Cancel request</Button>
      </Card>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-display font-extrabold"><Highlight>Merchant</Highlight></h1>
      <p className="mt-1 text-muted">Enter an amount. Your phone chirps the request; the customer&apos;s phone hears it.</p>
      <Card className="mt-6">
        {!address ? (
          <Button className="w-full" onClick={openConnectModal}>Connect wallet to get paid</Button>
        ) : (
          <>
            <AmountField value={amount} onChange={setAmount} autoFocus />
            <label className="mt-4 block">
              <span className="text-sm text-muted">Note (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={24} placeholder="Chai, table 4…"
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
            </label>
            <Button className="mt-5 w-full" disabled={!parsed.ok} loading={creating} onClick={create}>
              <Volume2 size={18} /> Request & chirp
            </Button>
          </>
        )}
      </Card>
      <div className="mt-6">
        <TodayCard />
      </div>
    </div>
  );
}
