"use client";
import { useCallback, useState } from "react";
import { percent } from "@/lib/escrow";
import { escrowError } from "@/lib/escrowError";
import { formatUsdc } from "@/lib/money";
import { useEscrowSend } from "@/hooks/useEscrowSend";
import Button from "../ui/Button";
import SplitPicker from "./SplitPicker";
import TextAction from "./TextAction";
import { splitText } from "./format";

const FORMS = new Set(["submit", "dispute", "propose"]);
const CONFIRM = new Set(["release", "claim", "refund", "agree", "fallback"]);
const SECONDARY = new Set(["refund", "dispute", "propose", "fallback"]);

// The buttons escrowActions allows for this wallet, with an inline confirm before money moves one way.
export default function EscrowActions({ net, id, deal, actions, role, freelancerName, onDone }) {
  const send = useEscrowSend(net);
  const [open, setOpen] = useState(null); // a form or confirm step
  // The opener hides once its form shows, so move focus into the form (stable ref: runs on mount only).
  const focusForm = useCallback((el) => el?.querySelector("textarea, input")?.focus(), []);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const amount = `$${formatUsdc(deal.amount)}`;
  const otherBps = role === "freelancer" ? deal.clientProposal : deal.freelancerProposal;

  const LABEL = {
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
      await send({ action, id, arg });
      setOpen(null);
    } catch (e) {
      setError(escrowError(e, action));
    }
    setBusy(null);
    onDone();
  }

  function press(action) {
    setError(null);
    if (FORMS.has(action) || CONFIRM.has(action)) return setOpen(open === action ? null : action);
    run(action, action === "agree" ? otherBps : undefined);
  }

  if (!actions.length) return null;

  return (
    <div className="mt-5 space-y-2">
      {actions.map((action) => (
        <div key={action}>
          {/* An open form has its own send and Close buttons, so its opener steps aside. */}
          {!(open === action && FORMS.has(action)) && (
            <Button variant={SECONDARY.has(action) ? "secondary" : "primary"} className="w-full" disabled={!!busy} loading={busy === action && !FORMS.has(action) && !CONFIRM.has(action)}
              onClick={() => press(action)} aria-expanded={FORMS.has(action) || CONFIRM.has(action) ? open === action : undefined}>
              {LABEL[action]}
            </Button>
          )}
          {open === action && CONFIRM.has(action) && (
            <div className="mt-2 rounded-2xl border border-line bg-field p-4 text-sm" role="group" aria-label="Confirm">
              <p>{QUESTION[action]}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="ghost" disabled={!!busy} onClick={() => setOpen(null)}>Not now</Button>
                <Button loading={busy === action} onClick={() => run(action, action === "agree" ? otherBps : undefined)}>Yes, {LABEL[action].toLowerCase()}</Button>
              </div>
            </div>
          )}
          {open === action && action === "submit" && <div ref={focusForm}><TextAction label="Send work" placeholder="A link to the work, or a short note" busy={busy === action} onSend={(t) => run(action, t)} onClose={() => setOpen(null)} /></div>}
          {open === action && action === "dispute" && <div ref={focusForm}><TextAction label="Raise a problem" placeholder="What's wrong with the work?" busy={busy === action} onSend={(t) => run(action, t)} onClose={() => setOpen(null)} /></div>}
          {open === action && action === "propose" && <div ref={focusForm}><SplitPicker amount={deal.amount} freelancerName={freelancerName} busy={busy === action} onPropose={(bps) => run(action, bps)} onClose={() => setOpen(null)} /></div>}
        </div>
      ))}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
