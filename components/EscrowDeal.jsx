"use client";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { zeroAddress } from "viem";
import { useEscrowDeal } from "@/hooks/useEscrowDeal";
import { escrowActions, escrowUrl, statusLabel } from "@/lib/escrow";
import { NETWORKS } from "@/lib/chains";
import { shortAddress } from "@/lib/format";
import { formatUsdc } from "@/lib/money";
import EscrowActions from "./escrow/EscrowActions";
import EscrowDispute from "./escrow/EscrowDispute";
import EscrowRules from "./escrow/EscrowRules";
import EscrowTimeline from "./escrow/EscrowTimeline";
import RequestCard from "./RequestCard";
import { dueText, nameOf, splitText } from "./escrow/format";
import AddressView from "./ui/AddressView";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Tilt from "./ui/Tilt";

const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
const LINK = /^https?:\/\/\S+$/;

export function EscrowNotice({ title, children }) {
  return (
    <Card role="alert">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </Card>
  );
}

// Anyone can create a deal into a freelancer's list, so only the freelancer's own work text may become a link.
export function PublicText({ label, text, link }) {
  if (!text) return null;
  return (
    <div className="flex gap-2">
      <dt className="w-16 shrink-0 text-subtle">{label}</dt>
      <dd className="min-w-0 break-words text-fg">
        {link && LINK.test(text) ? <a href={text} target="_blank" rel="noreferrer nofollow" className="text-accent underline">{text}</a> : text}
      </dd>
    </div>
  );
}

// One escrow deal for whoever opens the link: the freelancer, the client, or anyone else (read-only).
export default function EscrowDeal({ net, id, name }) {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { deal, chainNow, loading, error, refresh } = useEscrowDeal(net, id);

  if (!NETWORKS[net].escrow) return <EscrowNotice title="Escrow isn't available here">Escrow is on Arc Testnet only for now</EscrowNotice>;
  if (!deal && loading) return <Card><p className="text-muted">Loading escrow from Arc…</p></Card>;
  if (!deal)
    return (
      <Card role="alert">
        <p className="font-semibold">Couldn&apos;t load this escrow</p>
        <p className="mt-1 text-sm text-muted">{error ? "Arc didn't answer. Check your connection." : "No answer yet."}</p>
        <Button variant="secondary" className="mt-4 w-full" onClick={refresh}>Check again</Button>
      </Card>
    );
  if (deal.status === "None") return <BadLink />;

  const freelancerName = nameOf(name, deal.freelancer);
  const role = same(address, deal.freelancer) ? "freelancer" : same(address, deal.client) ? "client" : "other";
  const actions = chainNow === null ? [] : escrowActions(deal, address, chainNow);
  const unsettled = ["Funded", "Submitted", "Disputed"].includes(deal.status);
  const canStillSend = chainNow !== null && escrowActions(deal, deal.freelancer, chainNow).includes("submit");

  return (
    <Tilt max={3} innerClassName="ft-press-safe">
      <Card className="ft-pop">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted">Escrow deal #{id}</p>
          <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-fg">{statusLabel(deal.status)}</span>
        </div>
        <p className="text-5xl font-bold tracking-tight">${formatUsdc(deal.amount)}</p>
        <div className="mt-4 flex items-center gap-3">
          <Avatar address={deal.freelancer} size={40} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{freelancerName}{role === "freelancer" && " (you)"}</p>
            {name && <p className="text-xs text-subtle">Name set by the person who made this link. The address below is what counts.</p>}
          </div>
        </div>
        <p className="mt-4 mb-2 text-sm text-muted">Freelancer&apos;s address</p>
        <AddressView address={deal.freelancer} />

        <dl className="mt-5 space-y-1 text-sm">
          <PublicText label="For" text={deal.terms} />
          <div className="flex gap-2"><dt className="w-16 shrink-0 text-subtle">Due</dt><dd className="text-fg">{dueText(deal.dueDate)} (end of day, UTC)</dd></div>
          {deal.client !== zeroAddress && <div className="flex gap-2"><dt className="w-16 shrink-0 text-subtle">Client</dt><dd className="font-mono text-fg">{shortAddress(deal.client)}{role === "client" && " (you)"}</dd></div>}
          <PublicText label="Work" text={deal.work} link />
          {deal.status !== "Disputed" && <PublicText label="Problem" text={deal.reason} />}
          <PublicText label="Arbiter" text={deal.verdict} />
        </dl>
        {deal.status === "Split" && <p className="mt-3 text-sm text-fg">Settled: {splitText(deal.amount, deal.freelancerBps, freelancerName)}.</p>}

        <EscrowTimeline deal={deal} />
        {deal.status === "Disputed" && <EscrowDispute net={net} id={id} deal={deal} freelancerName={freelancerName} role={role} onDone={refresh} />}
        <EscrowRules due={dueText(deal.dueDate)} />
        {/* Only reached in the browser: the deal and the wallet are both read there, so window exists. */}
        {role === "client" && canStillSend && (
          <div className="mt-5">
            <p className="mb-3 text-sm text-muted">Send this to the freelancer so they can find the deal.</p>
            <RequestCard link={escrowUrl({ origin: window.location.origin, net, id, name })} title="Your escrow deal on FlashTap" text="I've paid into escrow. Send the work here." />
          </div>
        )}

        {!address && unsettled ? (
          <Button className="mt-5 w-full" onClick={openConnectModal}>Connect wallet</Button>
        ) : (
          <EscrowActions net={net} id={id} deal={deal} actions={actions} role={role} freelancerName={freelancerName} onDone={refresh} />
        )}
        {address && unsettled && actions.length === 0 && chainNow !== null && (
          <p className="mt-5 text-sm text-subtle">Nothing for this wallet to do right now.</p>
        )}
      </Card>
    </Tilt>
  );
}

export function BadLink() {
  return <EscrowNotice title="This escrow link isn't valid">Check the link with the person who sent it. It should end in a network and a deal number.</EscrowNotice>;
}
