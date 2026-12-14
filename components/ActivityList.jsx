"use client";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useAccount } from "wagmi";
import { zeroAddress } from "viem";
import { formatUsdc } from "@/lib/money";
import { shortAddress } from "@/lib/format";
import { useNetwork } from "@/lib/network";
import { useActivity } from "@/hooks/useActivity";

function when(ts) {
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ts * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function ActivityList() {
  const { address } = useAccount();
  const { network } = useNetwork();
  const { items, isLoading, error } = useActivity(address);
  if (!address) return null;

  return (
    <section aria-labelledby="activity-title">
      <h2 id="activity-title" className="mb-3 text-lg font-semibold">Activity</h2>
      {isLoading ? (
        <div className="space-y-2" aria-busy>
          {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-panel" />)}
        </div>
      ) : error ? (
        <p className="text-sm text-zinc-500">Could not load activity right now.</p>
      ) : !items.length ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-zinc-500">No USDC activity on Arc yet.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {items.map((a) => {
            const In = a.dir === "in";
            const who = a.counterparty === zeroAddress ? "Circle Gateway" : shortAddress(a.counterparty);
            return (
              <li key={`${a.hash}:${a.logIndex}`}>
                <a href={`${network.explorer}/tx/${a.hash}`} target="_blank" rel="noreferrer" className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-white/5">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${In ? "bg-emerald-500/15 text-emerald-400" : "bg-zinc-700/40 text-zinc-300"}`}>
                    {In ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{In ? `From ${who}` : `To ${who}`}</span>
                    <span className="block text-xs text-zinc-500">{[a.label, when(a.ts)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`font-mono font-semibold ${In ? "text-emerald-400" : "text-white"}`}>
                    {In ? "+" : "−"}${formatUsdc(a.value)}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
