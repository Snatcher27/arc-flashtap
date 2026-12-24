"use client";
import { useState } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { erc20Abi } from "viem";
import { ARC_USDC, NETWORKS } from "@/lib/chains";
import { dueSoon, nextFundStep, percent } from "@/lib/escrow";
import { escrowError } from "@/lib/escrowError";
import { formatUsdc } from "@/lib/money";
import { useEscrowSend } from "@/hooks/useEscrowSend";
import Button from "../ui/Button";
import Steps from "../ui/Steps";
import SplitPicker from "./SplitPicker";
import TextAction from "./TextAction";
import { splitText } from "./format";

const FORMS = new Set(["submit", "dispute", "propose"]);
const CONFIRM = new Set(["cancel", "release", "claim", "refund", "agree", "fallback"]);
const SECONDARY = new Set(["cancel", "refund", "dispute", "propose", "fallback"]);

// The buttons escrowActions allows for this wallet, with an inline confirm before money moves one way.
export default function EscrowActions({ net, id, deal, actions, role, freelancerName, chainNow, onDone }) {
  const { address, connector } = useAccount();
  const send = useEscrowSend(net);
  const [open, setOpen] = useState(null); // a form or confirm step
  const [busy, setBusy] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const { escrow, arc } = NETWORKS[net];
  const amount = `$${formatUsdc(deal.amount)}`;
  const otherBps = role === "freelancer" ? deal.clientProposal : deal.freelancerProposal;
  const canFund = actions.includes("fund");
  const usdc = { address: ARC_USDC, abi: erc20Abi, chainId: arc.id };
  const wallet = useReadContracts({
    contracts: [{ ...usdc, functionName: "allowance", args: [address, escrow] }, { ...usdc, functionName: "balanceOf", args: [address] }],
    query: { enabled: canFund && !!address },
  });
  const [allowance, balance] = wallet.data?.map((r) => r.result) ?? [];
  const lockOnly = allowance !== undefined && nextFundStep(allowance, deal.amount) === "lock";
  const short = balance !== undefined && balance < deal.amount;
  const passkey = connector?.id === "circlePasskey";

  const LABEL = {
    cancel: "Cancel invoice",
    fund: lockOnly ? "Lock USDC" : "Pay into escrow",
    submit: "Send work",
    release: "Release payment",
    claim: "Claim payment",
    refund: role === "client" ? "Get refund" : "Refund client",
    dispute: "Raise a problem",
    propose: "Propose a split",
    agree: otherBps === null ? "" : `Agree to ${percent(otherBps)} / ${percent(10_000 - otherBps)}`,
    fallback: "Split 50/50",
  };
  const QUESTION = {
    cancel: "Cancel this invoice? Nobody will be able to pay it. This can't be undone.",
    release: `Release ${amount} to ${freelancerName}? This can't be undone.`,
    claim: `Claim ${amount}? This can't be undone.`,
    refund: role === "client" ? `Get your ${amount} back? This can't be undone.` : `Refund ${amount} to the client? This can't be undone.`,
    agree: otherBps === null ? "" : `Agree to ${splitText(deal.amount, otherBps, freelancerName)}? This pays out now and can't be undone.`,
    fallback: `Split ${amount} 50/50 between ${freelancerName} and the client? This can't be undone.`,
  };

  async function run(action, arg) {
    setBusy(action);
    setError(null);
    try {
      await send({ action, id, amount: deal.amount, arg, onStep: (i, total) => setProgress({ i, total }) });
      setOpen(null);
    } catch (e) {
      setError(escrowError(e, action));
    }
    setBusy(null);
    setProgress(null);
    onDone();
    if (canFund) wallet.refetch();
  }

  function press(action) {
    setError(null);
    if (FORMS.has(action) || CONFIRM.has(action)) return setOpen(open === action ? null : action);
    run(action, action === "agree" ? otherBps : undefined);
  }

  if (!actions.length) return null;

  const fundSteps =
    busy === "fund" && progress?.total === 2
      ? [
          { label: "Approve USDC", state: progress.i === 0 ? "active" : "done" },
          { label: "Lock USDC", state: progress.i === 1 ? "active" : "todo" },
        ]
      : null;

  return (
    <div className="mt-5 space-y-2">
      {canFund && (
        <div className="mb-3 space-y-2 text-sm">
          <p className="text-muted">Your USDC is locked on Arc. It reaches {freelancerName} only when you release it, or as the rules above say.</p>
          {chainNow !== null && dueSoon(deal, chainNow) && (
            <p className="text-warn" role="alert">The due date is less than an hour away. {freelancerName} may not have time to send work before it passes.</p>
          )}
          {short && <p className="text-danger" role="alert">You have ${formatUsdc(balance)} USDC on Arc. You need {amount}.</p>}
          {lockOnly && <p className="text-subtle">USDC is already approved. One more step locks it.</p>}
          {!lockOnly && !passkey && <p className="text-subtle">Two signatures: approve USDC, then lock it.</p>}
        </div>
      )}
      {actions.map((action) => (
        <div key={action}>
          <Button variant={SECONDARY.has(action) ? "secondary" : "primary"} className="w-full" disabled={!!busy || (action === "fund" && short)} loading={busy === action && !FORMS.has(action) && !CONFIRM.has(action)}
            onClick={() => press(action)} aria-expanded={FORMS.has(action) || CONFIRM.has(action) ? open === action : undefined}>
            {action === "fund" && !lockOnly ? `${LABEL.fund} · ${amount}` : LABEL[action]}
          </Button>
          {open === action && CONFIRM.has(action) && (
            <div className="mt-2 rounded-2xl border border-line bg-field p-4 text-sm" role="group" aria-label="Confirm">
              <p>{QUESTION[action]}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="ghost" disabled={!!busy} onClick={() => setOpen(null)}>Not now</Button>
                <Button variant={action === "cancel" ? "danger" : "primary"} loading={busy === action} onClick={() => run(action, action === "agree" ? otherBps : undefined)}>Yes, {LABEL[action].toLowerCase()}</Button>
              </div>
            </div>
          )}
          {open === action && action === "submit" && <TextAction label="Send work" placeholder="A link to the work, or a short note" busy={busy === action} onSend={(t) => run(action, t)} onClose={() => setOpen(null)} />}
          {open === action && action === "dispute" && <TextAction label="Raise a problem" placeholder="What's wrong with the work?" busy={busy === action} onSend={(t) => run(action, t)} onClose={() => setOpen(null)} />}
          {open === action && action === "propose" && <SplitPicker amount={deal.amount} freelancerName={freelancerName} busy={busy === action} onPropose={(bps) => run(action, bps)} onClose={() => setOpen(null)} />}
        </div>
      ))}
      {fundSteps && <div className="pt-2"><Steps steps={fundSteps} /></div>}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
