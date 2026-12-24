"use client";
import { useCallback, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { CheckCircle2, Minus, Plus, Users } from "lucide-react";
import { decodeRequest, encodeRequest, newRequestId } from "@/lib/payload";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { splitAmount } from "@/lib/split";
import { useNetwork } from "@/lib/network";
import { useChirpLoop } from "@/hooks/useChirpLoop";
import { useSplitStatus } from "@/hooks/useSplitStatus";
import RequestCard from "@/components/RequestCard";
import AmountField from "@/components/ui/AmountField";
import Button from "@/components/ui/Button";
import Highlight from "@/components/ui/Highlight";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

const MIN = 2;
const MAX = 10;

// Split one bill into equal shares: each person gets their own request (chirp, QR or link).
export default function SplitPage() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const toast = useToast();
  const onChirpError = useCallback(() => toast("Could not play sound. Show the QR instead.", "error"), [toast]);
  const loop = useChirpLoop({ onError: onChirpError });

  const [amount, setAmount] = useState("");
  const [people, setPeople] = useState(3);
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [split, setSplit] = useState(null);
  const [selected, setSelected] = useState(0);
  const live = split && split.shares[0].network === network.id ? split : null;
  const statuses = useSplitStatus(live?.shares, live?.fromBlock);

  const parsed = parseUsdc(amount);
  let tooSmall = false;
  if (parsed.ok) {
    try {
      splitAmount(parsed.value, people);
    } catch {
      tooSmall = true;
    }
  }

  async function create() {
    setCreating(true);
    try {
      const fromBlock = await client.getBlockNumber();
      const base = note.trim().slice(0, 18);
      const now = Date.now();
      const shares = splitAmount(parsed.value, people).map((value, i) => ({
        ...decodeRequest(encodeRequest({ network: network.id, to: address, amount: value, id: newRequestId(), note: `${base} ${i + 1}/${people}`.trim() })),
        createdBlock: fromBlock,
        createdAt: now + i, // person 1 is "oldest", so equal direct transfers fill shares in order
      }));
      setSplit({ shares, fromBlock, total: parsed.value });
      setSelected(0);
    } catch (e) {
      toast(e?.message === "Amount too small to split" ? e.message : "Could not reach Arc. Check your connection and try again.", "error");
    }
    setCreating(false);
  }

  function pick(i) {
    loop.stop();
    setSelected(i);
  }

  function reset() {
    loop.stop();
    setSplit(null);
    setAmount("");
    setNote("");
  }

  if (live) {
    const share = live.shares[selected];
    const paidCount = live.shares.filter((s) => statuses.has(s.id)).length;
    const status = statuses.get(share.id);
    return (
      <div className="space-y-4">
        <Card>
          <p className="text-sm text-muted">Split ${formatUsdc(live.total)} · {paidCount} of {live.shares.length} paid</p>
          <div className="mt-3 grid grid-cols-5 gap-2" role="tablist" aria-label="People">
            {live.shares.map((s, i) => {
              const paid = statuses.has(s.id);
              return (
                <button key={s.id} role="tab" aria-selected={i === selected} onClick={() => pick(i)}
                  className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border text-sm font-semibold ${i === selected ? "border-accent text-accent" : "border-line text-muted"} ${paid ? "bg-success/15" : ""}`}>
                  {paid && <CheckCircle2 size={14} className="text-success" />}{i + 1}
                </button>
              );
            })}
          </div>
        </Card>
        <Card className="text-center">
          <p className="text-sm text-muted">Person {selected + 1} of {live.shares.length}</p>
          <p className="text-5xl font-bold tracking-tight">${formatUsdc(share.amount)}</p>
          {status ? (
            <a href={`${network.explorer}/tx/${status.txHash}`} target="_blank" rel="noreferrer"
              className="my-4 inline-flex items-center gap-2 rounded-full bg-success/15 px-4 py-1 text-sm font-semibold text-success">
              <CheckCircle2 size={16} /> {status.exact ? "Paid" : "Paid · matched by amount"}
            </a>
          ) : (
            <p className="my-4 text-sm text-subtle">Waiting for person {selected + 1}…</p>
          )}
          {!status && <RequestCard key={share.id} request={share} loop={loop} qrFirst block={live.fromBlock} />}
        </Card>
        <Button variant="ghost" className="w-full" onClick={reset}>New split</Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-display font-extrabold">Split <Highlight>bill</Highlight></h1>
      <p className="mt-1 text-muted">Everyone pays their share to you, each with their own chirp, QR or link.</p>
      <Card className="mt-6">
        {!address ? (
          <Button className="w-full" onClick={openConnectModal}>Connect wallet to split</Button>
        ) : (
          <>
            <AmountField value={amount} onChange={setAmount} label="Total bill" />
            <div className="mt-4">
              <span className="text-sm text-muted">People</span>
              <div className="mt-2 flex items-center gap-3">
                <Button variant="secondary" aria-label="Fewer people" disabled={people <= MIN} onClick={() => setPeople((n) => n - 1)}><Minus size={18} /></Button>
                <span className="flex flex-1 items-center justify-center gap-2 text-2xl font-semibold"><Users size={20} className="text-accent" />{people}</span>
                <Button variant="secondary" aria-label="More people" disabled={people >= MAX} onClick={() => setPeople((n) => n + 1)}><Plus size={18} /></Button>
              </div>
              {parsed.ok && !tooSmall && <p className="mt-2 text-center text-sm text-muted">About ${formatUsdc(parsed.value / BigInt(people))} each</p>}
              {tooSmall && <p className="mt-2 text-center text-sm text-danger">Amount too small to split</p>}
            </div>
            <label className="mt-4 block">
              <span className="text-sm text-muted">Note (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={18} placeholder="Dinner"
                className="mt-2 min-h-12 w-full rounded-2xl border border-line bg-field px-4 text-fg outline-none focus:border-accent" />
            </label>
            <Button className="mt-5 w-full" disabled={!parsed.ok || tooSmall} loading={creating} onClick={create}>
              <Users size={18} /> Split
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
