import { ChevronRight } from "lucide-react";
import { formatUsdc } from "@/lib/money";
import { shortAddress } from "@/lib/format";

export default function HeardList({ heard, onPick }) {
  if (!heard.length) return null;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">{heard.length === 1 ? "Heard a request" : `Heard ${heard.length} requests: pick yours`}</p>
      {heard.map((r) => (
        <button key={r.id} onClick={() => onPick(r.id)}
          className="ft-pop flex min-h-16 w-full items-center justify-between rounded-2xl border border-line bg-panel px-4 py-3 text-left hover:border-accent">
          <span>
            <span className="block text-xl font-bold">${formatUsdc(r.amount)}</span>
            <span className="block text-sm text-muted">{r.note || "No note"} · to {r.name ? `${r.name} · ` : ""}{shortAddress(r.to)}</span>
          </span>
          <ChevronRight className="text-subtle" />
        </button>
      ))}
    </div>
  );
}
