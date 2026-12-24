import AiSuggestion from "./AiSuggestion";
import { splitText } from "./format";

// Both sides' proposals while a problem is open, and the AI suggestion for the two of them. Agreeing sends the same
// split back, which pays out.
export default function EscrowDispute({ net, id, deal, freelancerName, role, onDone }) {
  const rows = [
    { who: role === "client" ? "You propose" : "The client proposes", bps: deal.clientProposal },
    { who: role === "freelancer" ? "You propose" : `${freelancerName} proposes`, bps: deal.freelancerProposal },
  ];
  return (
    <div className="mt-5 rounded-2xl border border-line bg-field/60 p-4 text-sm">
      <p className="font-semibold">Problem raised</p>
      {deal.reason && <p className="mt-1 break-words text-muted">“{deal.reason}”</p>}
      <dl className="mt-3 space-y-2">
        {rows.map((r) => (
          <div key={r.who}>
            <dt className="text-subtle">{r.who}</dt>
            <dd className="text-fg">{r.bps === null ? "No split yet" : splitText(deal.amount, r.bps, freelancerName)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-subtle">When both sides propose the same split, it pays out at once.</p>
      {(role === "client" || role === "freelancer") && <AiSuggestion net={net} id={id} deal={deal} role={role} freelancerName={freelancerName} onDone={onDone} />}
    </div>
  );
}
