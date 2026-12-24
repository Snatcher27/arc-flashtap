import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { liveLine } from "@/lib/stats";
import { readStats, storeReady } from "@/lib/statsStore";

// "Live on Arc" line under the hero, from the same counter as /stats. Renders nothing until there is a payment.
export default async function LiveStats({ net = "testnet", label = "Arc Testnet" }) {
  if (!storeReady()) return null;
  let line = null;
  try {
    line = liveLine(await readStats(net, new Date().toISOString().slice(0, 10)));
  } catch {
    return null;
  }
  if (!line) return null;
  return (
    <Link href={`/stats?net=${net}`} className="mt-6 block max-w-lg rounded-2xl border border-line bg-panel px-4 py-3 text-sm hover:border-accent">
      <span className="flex items-center gap-2 font-semibold">
        <span className="relative flex h-2.5 w-2.5" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
        </span>
        Live on {label}
      </span>
      <span className="mt-1 block text-muted">{[line.payments, line.paid, line.last].filter(Boolean).join(" · ")}</span>
      <span className="mt-1 inline-flex items-center gap-1 font-semibold text-accent">See every payment <ArrowRight size={14} /></span>
    </Link>
  );
}
