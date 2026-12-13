"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import QRCode from "react-qr-code";
import { QrCode, Volume2, VolumeX } from "lucide-react";
import { clearMerchantState, readMerchantRaw, restoreMerchantState, saveMerchantState, subscribeMerchantState } from "@/lib/match";
import { decodeRequest, encodeRequest, newRequestId, requestToUrl } from "@/lib/payload";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { chirp } from "@/lib/sound";
import { useMerchantWatch } from "@/hooks/useMerchantWatch";
import PaidOverlay from "@/components/PaidOverlay";
import AddressView from "@/components/ui/AddressView";
import AmountField from "@/components/ui/AmountField";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

const CHIRP_PERIOD_MS = 4000;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

export default function MerchantPage() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const toast = useToast();

  const raw = useSyncExternalStore(subscribeMerchantState, readMerchantRaw, () => null);
  const stored = useMemo(() => restoreMerchantState(raw), [raw]);
  const active = stored && stored.request.network === network.id ? stored : null;
  const { status, payment } = useMerchantWatch(active?.request, active?.fromBlock);

  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [chirping, setChirping] = useState(false);
  const chirpingRef = useRef(false);

  const stopChirp = () => {
    chirpingRef.current = false;
    setChirping(false);
  };
  useEffect(() => {
    if (status === "paid") chirpingRef.current = false;
  }, [status]);
  useEffect(() => () => (chirpingRef.current = false), []);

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
      startChirp(request);
    } catch {
      toast("Could not reach Arc. Check your connection and try again.", "error");
    }
    setCreating(false);
  }

  async function startChirp(request) {
    if (chirpingRef.current) return stopChirp();
    chirpingRef.current = true;
    setChirping(true);
    const bytes = encodeRequest(request);
    while (chirpingRef.current) {
      const t0 = Date.now();
      try {
        await chirp(bytes);
      } catch {
        toast("Could not play sound. Show the QR instead.", "error");
        break;
      }
      await sleep(Math.max(500, CHIRP_PERIOD_MS - (Date.now() - t0)));
    }
    stopChirp();
  }

  function reset() {
    stopChirp();
    setShowQr(false);
    clearMerchantState();
  }

  if (active && status === "paid")
    return <PaidOverlay request={active.request} payment={payment} network={network} onNew={reset} />;

  if (active) {
    const { request } = active;
    return (
      <Card className="text-center">
        <p className="text-sm text-zinc-400">Requesting</p>
        <p className="text-6xl font-bold tracking-tight">${formatUsdc(request.amount)}</p>
        {request.note && <p className="mt-1 text-lg text-zinc-300">“{request.note}”</p>}

        <div className="my-6 flex items-center justify-center gap-3 text-accent" role="status">
          <span className="ft-pulse h-3 w-3 rounded-full bg-accent" />
          Waiting for payment…
        </div>

        {showQr && (
          <div className="mx-auto mb-4 w-fit rounded-2xl bg-white p-4">
            <QRCode value={requestToUrl(request, window.location.origin)} size={220} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button onClick={() => startChirp(request)} variant={chirping ? "secondary" : "primary"}>
            {chirping ? <><VolumeX size={18} /> Stop</> : <><Volume2 size={18} /> Chirp</>}
          </Button>
          <Button variant="secondary" onClick={() => setShowQr((v) => !v)}>
            <QrCode size={18} /> {showQr ? "Hide QR" : "Show QR"}
          </Button>
        </div>
        <p className="mt-4 text-left text-xs text-zinc-500">Paying to</p>
        <AddressView address={request.to} />
        <Button variant="ghost" className="mt-3 w-full" onClick={reset}>Cancel request</Button>
      </Card>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-bold">Merchant</h1>
      <p className="mt-1 text-zinc-400">Enter an amount. Your phone chirps the request; the customer&apos;s phone hears it.</p>
      <Card className="mt-6">
        {!address ? (
          <Button className="w-full" onClick={openConnectModal}>Connect wallet to get paid</Button>
        ) : (
          <>
            <AmountField value={amount} onChange={setAmount} autoFocus />
            <label className="mt-4 block">
              <span className="text-sm text-zinc-400">Note (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={24} placeholder="Chai, table 4…"
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-black px-4 text-white outline-none focus:border-accent" />
            </label>
            <Button className="mt-5 w-full" disabled={!parsed.ok} loading={creating} onClick={create}>
              <Volume2 size={18} /> Request & chirp
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
