"use client";
import { useCallback, useEffect, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { QrCode } from "lucide-react";
import { decodeRequest, encodeRequest, newRequestId } from "@/lib/payload";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { saveLabel } from "@/lib/activity";
import { useChirpLoop } from "@/hooks/useChirpLoop";
import { useMerchantWatch } from "@/hooks/useMerchantWatch";
import PaidOverlay from "@/components/PaidOverlay";
import RequestCard from "@/components/RequestCard";
import AmountField from "@/components/ui/AmountField";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

// Ask someone for USDC: share a link or QR (works across the room or across the world).
export default function RequestPage() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const toast = useToast();
  const onChirpError = useCallback(() => toast("Could not play sound. Share the link instead.", "error"), [toast]);
  const loop = useChirpLoop({ onError: onChirpError });

  const [active, setActive] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const live = active && active.request.network === network.id ? active : null;
  const { status, payment } = useMerchantWatch(live?.request, live?.fromBlock);
  const { halt } = loop;
  useEffect(() => {
    if (status !== "paid") return;
    halt();
    saveLabel(address, payment?.txHash, "Request");
  }, [status, halt, address, payment]);

  const parsed = parseUsdc(amount);

  async function create() {
    setCreating(true);
    try {
      const fromBlock = await client.getBlockNumber();
      const request = decodeRequest(encodeRequest({ network: network.id, to: address, amount: parsed.value, id: newRequestId(), note: note.trim() }));
      setActive({ request, fromBlock });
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
  }

  if (live && status === "paid") return <PaidOverlay request={live.request} payment={payment} network={network} onNew={reset} />;

  if (live)
    return (
      <Card className="text-center">
        <p className="text-sm text-zinc-400">Request</p>
        <p className="text-5xl font-bold tracking-tight">${formatUsdc(live.request.amount)}</p>
        {live.request.note && <p className="mt-1 text-zinc-300">“{live.request.note}”</p>}
        <p className="mb-5 mt-2 text-sm text-zinc-500">Scan, tap the link, or hear the chirp. This screen turns green when it&apos;s paid.</p>
        <RequestCard request={live.request} loop={loop} qrFirst />
        <Button variant="ghost" className="mt-3 w-full" onClick={reset}>New request</Button>
      </Card>
    );

  return (
    <div>
      <h1 className="text-3xl font-bold">Request</h1>
      <p className="mt-1 text-zinc-400">Make a link or QR anyone can pay from their Gateway balance or Arc wallet.</p>
      <Card className="mt-6">
        {!address ? (
          <Button className="w-full" onClick={openConnectModal}>Connect wallet to request</Button>
        ) : (
          <>
            <AmountField value={amount} onChange={setAmount} />
            <label className="mt-4 block">
              <span className="text-sm text-zinc-400">What&apos;s it for? (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={24} placeholder="Dinner split, rent…"
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-black px-4 text-white outline-none focus:border-accent" />
            </label>
            <Button className="mt-5 w-full" disabled={!parsed.ok} loading={creating} onClick={create}>
              <QrCode size={18} /> Create request
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
