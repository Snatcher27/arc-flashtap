"use client";
import { useState } from "react";
import { percent, splitAmounts } from "@/lib/escrow";
import { escrowError } from "@/lib/escrowError";
import { formatUsdc } from "@/lib/money";
import { useEscrowSend } from "@/hooks/useEscrowSend";
import Button from "../ui/Button";

// Asks the server for an AI split on a button press. "Agree to this split" proposes it on-chain from this wallet,
// the same proposeSplit call as "Propose a split". If the other side already proposed the same split, that pays out.
// The arbiter only reads it: they are not a side, so there is nothing to agree to.
export default function AiSuggestion({ net, id, deal, role, freelancerName, onDone }) {
  const send = useEscrowSend(net);
  const [state, setState] = useState("idle"); // idle | loading | ready | error
  const [suggestion, setSuggestion] = useState(null);
  const [message, setMessage] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [proposed, setProposed] = useState(false);

  const arbiter = role === "arbiter";

  async function ask() {
    setState("loading");
    setMessage(null);
    setProposed(false);
    try {
      const res = await fetch("/api/escrow/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ net, id }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(res.status === 503 && body.error === "The AI suggestion isn't available yet" ? `The AI suggestion isn't available yet. You can still ${arbiter ? "settle" : "propose a split"} below.` : body.error || "Couldn't get a suggestion. Try again.");
        return setState("error");
      }
      setSuggestion(body);
      setState("ready");
    } catch {
      setMessage("Couldn't reach FlashTap. Check your connection.");
      setState("error");
    }
  }

  const otherBps = role === "freelancer" ? deal.clientProposal : deal.freelancerProposal;
  const paysOut = suggestion && otherBps === suggestion.freelancerBps;
  const mine = role === "freelancer" ? deal.freelancerProposal : deal.clientProposal;

  async function agree() {
    setBusy(true);
    setSendError(null);
    try {
      await send({ action: "propose", id, amount: deal.amount, arg: suggestion.freelancerBps });
      setConfirm(false);
      setProposed(true);
    } catch (e) {
      setSendError(escrowError(e, "propose"));
    }
    setBusy(false);
    onDone();
  }

  const bps = suggestion?.freelancerBps;
  const amounts = suggestion ? splitAmounts(deal.amount, bps) : null;
  const back = role === "client" ? "back to you" : "back to the client";

  return (
    <div className="mt-4 border-t border-line pt-4">
      {state !== "ready" && (
        <Button variant="secondary" className="w-full" loading={state === "loading"} onClick={ask}>Ask AI for a fair split</Button>
      )}
      {state === "error" && <p className="mt-2 text-sm text-muted" role="alert">{message}</p>}
      {state === "ready" && (
        <div aria-live="polite">
          <p className="font-semibold">AI suggestion: {percent(bps)} to {freelancerName}, {percent(10_000 - bps)} {back}</p>
          <p className="mt-1 text-muted">${formatUsdc(amounts.toFreelancer)} to {freelancerName}, ${formatUsdc(amounts.toClient)} {back}</p>
          <p className="mt-2 break-words text-fg">{suggestion.reason}</p>
          {arbiter ? null : proposed || mine === bps ? (
            <p className="mt-3 text-sm text-fg">You proposed this split. It pays out when the other side agrees to it.</p>
          ) : confirm ? (
            <div className="mt-3 rounded-2xl border border-line bg-field p-4" role="group" aria-label="Confirm">
              <p>The other side already proposed this split. Agreeing pays out now and can&apos;t be undone.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>Not now</Button>
                <Button loading={busy} onClick={agree}>Yes, agree</Button>
              </div>
            </div>
          ) : (
            <Button className="mt-3 w-full" loading={busy} onClick={() => (paysOut ? setConfirm(true) : agree())}>Agree to this split</Button>
          )}
          {sendError && <p className="mt-2 text-sm text-danger" role="alert">{sendError}</p>}
        </div>
      )}
      <p className="mt-2 text-xs text-subtle">{arbiter ? "Only a suggestion. Nothing moves until you settle." : "Only a suggestion. Nothing moves unless both of you agree, or the arbiter decides."}</p>
    </div>
  );
}
