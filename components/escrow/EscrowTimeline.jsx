import { ARBITER_WINDOW_S, REVIEW_WINDOW_S, timeline } from "@/lib/escrow";
import Steps from "../ui/Steps";
import { timeText } from "./format";

// Paid into escrow → Work sent → Paid / Refunded / Split, and the next deadline that matters.
export default function EscrowTimeline({ deal }) {
  const steps = timeline(deal).map((t) => ({ label: t.at ? `${t.label} · ${timeText(t.at)}` : t.label, state: t.done ? "done" : "todo" }));
  const next =
    deal.status === "Submitted"
      ? `Review window ends ${timeText(deal.submittedAt + REVIEW_WINDOW_S)}`
      : deal.status === "Disputed"
        ? `Problem raised ${timeText(deal.disputedAt)}. A 50/50 split opens ${timeText(deal.disputedAt + ARBITER_WINDOW_S)} if the arbiter hasn't decided.`
        : null;
  return (
    <div className="mt-5">
      <Steps steps={steps} />
      {next && <p className="mt-3 text-xs text-subtle">{next}</p>}
    </div>
  );
}
