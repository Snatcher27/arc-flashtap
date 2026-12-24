"use client";
import { useState } from "react";
import Link from "next/link";
import { useAccount, useBlock, usePublicClient, useReadContract } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { escrowUrl, fallbackLeft, newestIds, normalizeDeal, percent, queueRows, settledNotice, splitAmounts } from "@/lib/escrow";
import { escrowAbi } from "@/lib/escrowAbi";
import { escrowError } from "@/lib/escrowError";
import { formatUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { NETWORKS } from "@/lib/chains";
import { useEscrowSend } from "@/hooks/useEscrowSend";
import { EscrowNotice, PublicText } from "./EscrowDeal";
import AiSuggestion from "./escrow/AiSuggestion";
import SplitPicker from "./escrow/SplitPicker";
import { PublicTextField, textFits } from "./escrow/TextAction";
import { nameOf, splitText, timeText } from "./escrow/format";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Highlight from "./ui/Highlight";
import { useToast } from "./ui/Toast";

const POLL_MS = 30_000;

// Settles one disputed deal. The inputs lock while the confirmation shows, so what it says is what gets sent.
function SettleForm({ net, id, deal, onDone, onGone }) {
  const send = useEscrowSend(net);
  const { escrow, arc } = NETWORKS[net];
  const client = usePublicClient({ chainId: arc.id });
  const toast = useToast();
  const [verdict, setVerdict] = useState("");
  const [bps, setBps] = useState(null); // set = asking to confirm
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const amounts = bps === null ? null : splitAmounts(deal.amount, bps);

  async function settle() {
    setBusy(true);
    setError(null);
    try {
      await send({ action: "resolve", id, arg: [bps, verdict.trim()] });
      toast(`Escrow #${id} settled`);
      setBps(null);
    } catch (e) {
      setError(escrowError(e, "resolve"));
      // If someone else settled it, this card is about to leave the list: say so at the top of the page instead.
      const now = await client.readContract({ address: escrow, abi: escrowAbi, functionName: "getDeal", args: [BigInt(id)] }).catch(() => null);
      const notice = now && settledNotice(id, normalizeDeal(now).status);
      if (notice) onGone(notice);
    }
    setBusy(false);
    onDone();
  }

  return (
    <div className="mt-4">
      <fieldset disabled={bps !== null} className="min-w-0">
        <SplitPicker amount={deal.amount} freelancerName="the freelancer" label="Settle" ready={textFits(verdict)} onPropose={setBps}>
          <div className="mt-3">
            <p className="mb-1 text-sm font-semibold">Your reason</p>
            <PublicTextField label="Your reason" placeholder="Why this split" value={verdict} onChange={setVerdict} />
          </div>
        </SplitPicker>
      </fieldset>
      {bps !== null && (
        <div className="mt-3 rounded-2xl border border-line bg-field p-4 text-sm" role="group" aria-label="Confirm">
          <p>Settle: {percent(bps)} (${formatUsdc(amounts.toFreelancer)}) to freelancer, {percent(10_000 - bps)} (${formatUsdc(amounts.toClient)}) back to the client? This can&apos;t be undone.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setBps(null)}>Not now</Button>
            <Button loading={busy} onClick={settle}>Yes, settle</Button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}

function Dispute({ net, id, deal, chainNow, onDone, onGone }) {
  const proposals = [
    ["Client proposes", deal.clientProposal],
    ["Freelancer proposes", deal.freelancerProposal],
  ];
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <Link href={escrowUrl({ net, id })} className="text-sm text-accent underline">Escrow deal #{id}</Link>
        <span className="text-right text-xs font-semibold text-warn">{chainNow === null ? "Reading Arc time…" : fallbackLeft(deal.disputedAt, chainNow)}</span>
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight">${formatUsdc(deal.amount)}</p>
      <p className="text-xs text-subtle">
        Freelancer {nameOf("", deal.freelancer)} · Client {nameOf("", deal.client)} · Problem raised {timeText(deal.disputedAt)}
      </p>
      <dl className="mt-3 space-y-1 text-sm">
        <PublicText label="For" text={deal.terms} />
        <PublicText label="Work" text={deal.work} link />
        <PublicText label="Problem" text={deal.reason} />
      </dl>
      <dl className="mt-3 space-y-2 text-sm">
        {proposals.map(([who, bps]) => (
          <div key={who}>
            <dt className="text-subtle">{who}</dt>
            <dd className="text-fg">{bps === null ? "No split yet" : splitText(deal.amount, bps, "the freelancer")}</dd>
          </div>
        ))}
      </dl>
      <div className="text-sm">
        <AiSuggestion net={net} id={id} deal={deal} role="arbiter" freelancerName="the freelancer" onDone={onDone} />
      </div>
      <SettleForm net={net} id={id} deal={deal} onDone={onDone} onGone={onGone} />
    </Card>
  );
}

// The disputed deals among the newest 200, oldest dispute first. One query under a fixed key reads the count and the
// deals together: the last list stays up while the next one loads, so a card keeps what the arbiter has typed.
function Queue({ network }) {
  const client = usePublicClient({ chainId: network.arc.id });
  const [notices, setNotices] = useState([]);
  const list = useQuery({
    queryKey: ["escrowQueue", network.arc.id, network.escrow],
    refetchInterval: POLL_MS,
    queryFn: async () => {
      const contract = { address: network.escrow, abi: escrowAbi };
      const ids = newestIds(await client.readContract({ ...contract, functionName: "dealCount" }));
      const contracts = ids.map((id) => ({ ...contract, functionName: "getDeal", args: [id] }));
      // batchSize is bytes of call data: about 110 deals per request.
      return queueRows(ids, ids.length ? await client.multicall({ contracts, batchSize: 4096 }) : []);
    },
  });
  const block = useBlock({ chainId: network.arc.id, query: { refetchInterval: 10_000 } });

  const { data: queue, isError, refetch } = list;
  const chainNow = block.data ? Number(block.data.timestamp) : null;
  const gone = (notice) => setNotices((all) => (all.includes(notice) ? all : [...all, notice]));

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-display font-extrabold">Problems to <Highlight>settle</Highlight></h1>
      {notices.map((notice) => (
        <Card key={notice} role="alert"><p className="text-sm">{notice}</p></Card>
      ))}
      {isError && (
        <Card role="alert">
          <p className="text-sm text-muted">Arc didn&apos;t answer, so this list may be incomplete.</p>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => refetch()}>Check again</Button>
        </Card>
      )}
      {!isError && !queue && <Card><p className="text-muted">Loading from Arc…</p></Card>}
      {!isError && queue?.length === 0 && <Card><p className="text-muted">No problems waiting.</p></Card>}
      {queue?.map(({ id, deal }) => (
        <Dispute key={id} net={network.id} id={id} deal={deal} chainNow={chainNow} onDone={refetch} onGone={gone} />
      ))}
    </div>
  );
}

export default function EscrowAdmin() {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const arbiter = useReadContract({
    address: network.escrow ?? undefined,
    abi: escrowAbi,
    chainId: network.arc.id,
    functionName: "arbiter",
    query: { enabled: !!network.escrow && !!address },
  });

  if (!network.escrow) return <EscrowNotice title="Escrow isn't available here">Escrow is on Arc Testnet only for now</EscrowNotice>;
  if (!address)
    return (
      <Card>
        <p className="text-muted">Connect a wallet to continue.</p>
        <Button className="mt-4 w-full" onClick={openConnectModal}>Connect wallet</Button>
      </Card>
    );
  if (!arbiter.data)
    return arbiter.isError ? (
      <Card role="alert">
        <p className="text-sm text-muted">Arc didn&apos;t answer. Check your connection.</p>
        <Button variant="secondary" className="mt-4 w-full" onClick={() => arbiter.refetch()}>Check again</Button>
      </Card>
    ) : (
      <Card><p className="text-muted">Loading from Arc…</p></Card>
    );
  if (arbiter.data.toLowerCase() !== address.toLowerCase()) return <EscrowNotice title="Not available">This page is for the escrow arbiter.</EscrowNotice>;
  return <Queue network={network} />;
}
