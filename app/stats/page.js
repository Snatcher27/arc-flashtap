import Link from "next/link";
import { ExternalLink } from "lucide-react";
import Card from "@/components/ui/Card";
import Highlight from "@/components/ui/Highlight";
import { NETWORKS } from "@/lib/chains";
import { formatUsdc } from "@/lib/money";
import { shortAddress } from "@/lib/format";
import { readStats, storeReady } from "@/lib/statsStore";

export const metadata = { title: "Usage · FlashTap", description: "Live FlashTap payments on Arc, each one checkable on-chain." };
export const dynamic = "force-dynamic";

const VIA = { gateway: "Circle Gateway", wallet: "Arc wallet", passkey: "Passkey wallet", escrow: "Escrow" };
const SOURCE = { chirp: "Sound", qr: "QR code", link: "Link", other: "Other" };

function Stat({ value, label, note }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
      {note && <p className="mt-1 text-xs text-subtle">{note}</p>}
    </Card>
  );
}

function Split({ title, counts, names }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return (
    <Card>
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-3 space-y-2">
        {Object.entries(names).map(([key, name]) => (
          <li key={key}>
            <div className="flex justify-between text-sm"><span className="text-muted">{name}</span><span className="font-mono">{counts[key] ?? 0}</span></div>
            <div className="mt-1 h-2 rounded-full bg-field"><div className="h-2 rounded-full bg-accent" style={{ width: `${((counts[key] ?? 0) / total) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function StatsPage({ searchParams }) {
  const params = await searchParams;
  const net = NETWORKS[params?.net] ?? NETWORKS.testnet;
  const tabs = Object.values(NETWORKS).map((n) => (
    <Link key={n.id} href={`/stats?net=${n.id}`} aria-current={n.id === net.id ? "page" : undefined}
      className={`min-h-10 rounded-xl px-4 py-2 text-sm font-semibold ${n.id === net.id ? "bg-accent text-accent-fg" : "text-muted"}`}>
      {n.id === "testnet" ? "Testnet" : "Mainnet"}
    </Link>
  ));

  let s = null;
  if (storeReady()) {
    try {
      s = await readStats(net.id, new Date().toISOString().slice(0, 10));
    } catch {
      s = null;
    }
  }
  const peak = s ? Math.max(1, ...s.days.map((d) => d.count)) : 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-display font-extrabold">FlashTap <Highlight>usage</Highlight></h1>
        <p className="mt-2 text-muted">
          Live numbers. Each payment is counted only after our server reads it on Arc and finds a FlashTap-tagged USDC transfer, a Circle Gateway
          mint or an escrow payout, so every one below links to its transaction.
        </p>
      </div>
      <nav className="inline-flex rounded-2xl border border-line bg-panel p-1">{tabs}</nav>

      {!s ? (
        <Card><p className="text-muted">Numbers will show here soon. Payments are counted from launch of this page.</p></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Stat value={s.count} label="Payments" note="Counted from launch of this page" />
            <Stat value={`$${formatUsdc(s.volume)}`} label="USDC paid" />
          </div>

          <Card>
            <h2 className="font-semibold">Payments per day</h2>
            <p className="text-xs text-subtle">Last 14 days, UTC</p>
            <div className="mt-4 flex h-28 items-end gap-1" role="img" aria-label={`Payments per day: ${s.days.map((d) => `${d.day} ${d.count}`).join(", ")}`}>
              {s.days.map((d) => (
                <div key={d.day} className="flex flex-1 flex-col items-center justify-end gap-1">
                  {d.count > 0 && <span className="text-[10px] text-subtle">{d.count}</span>}
                  <div className={`w-full rounded-t ${d.count ? "bg-accent" : "bg-field"}`} style={{ height: `${Math.max(4, (d.count / peak) * 88)}px` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-subtle"><span>{s.days[0].day.slice(5)}</span><span>today</span></div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Split title="How it was asked for" counts={s.source} names={SOURCE} />
            <Split title="Paid from" counts={s.via} names={VIA} />
          </div>

          <Card>
            <h2 className="font-semibold">Latest payments</h2>
            {s.recent.length === 0 ? (
              <p className="mt-2 text-sm text-muted">None yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {s.recent.map((r) => (
                  <li key={r.hash} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-semibold">${formatUsdc(r.amount)} <span className="font-normal text-muted">to {shortAddress(r.to)}</span></p>
                      <p className="text-xs text-subtle">{SOURCE[r.source] ?? "Other"} · {VIA[r.via] ?? r.via} · {new Date(r.at).toISOString().slice(0, 16).replace("T", " ")} UTC</p>
                    </div>
                    <a href={`${net.explorer}/tx/${r.hash}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-accent" aria-label="View on explorer">
                      Arc <ExternalLink size={14} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
