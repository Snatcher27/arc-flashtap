"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import { ChevronDown } from "lucide-react";
import { formatUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { useUsdcBalances } from "@/hooks/useUsdcBalances";
import { useGatewayBalances } from "@/hooks/useGatewayBalances";
import Card from "./ui/Card";
import CountUp from "./ui/CountUp";
import Tilt from "./ui/Tilt";

export default function BalanceCard() {
  const { address } = useAccount();
  const { network } = useNetwork();
  const wallet = useUsdcBalances(address);
  const gateway = useGatewayBalances(address);
  const [open, setOpen] = useState(false);
  const arc = wallet.balances.arc ?? 0n;

  if (!address) {
    return (
      <Tilt>
        <Card className="bg-gradient-to-br from-panel to-ink">
          <p className="text-sm text-muted">Total USDC</p>
          <p className="mt-1 text-4xl font-bold">—</p>
          <p className="mt-2 text-xs text-subtle">Connect a wallet to see your Arc and Gateway balance.</p>
        </Card>
      </Tilt>
    );
  }

  return (
    <Tilt>
      <Card className="bg-gradient-to-br from-panel to-ink">
        <button onClick={() => setOpen((o) => !o)} className="w-full text-left" aria-expanded={open}>
          <p className="text-sm text-muted">Total USDC · {network.label}</p>
          <p className="mt-1 text-4xl font-bold tabular-nums">$<CountUp value={arc + gateway.total} format={formatUsdc} /></p>
          <div className="mt-3 flex gap-4 text-sm">
            <span><span className="text-subtle">Arc wallet </span>${formatUsdc(arc)}</span>
            <span><span className="text-subtle">Gateway </span>${formatUsdc(gateway.total)}</span>
            <ChevronDown size={18} className={`ml-auto text-subtle transition ${open ? "rotate-180" : ""}`} />
          </div>
        </button>
        {open && (
          <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            {Object.values(network.sources).map((s) => (
              <li key={s.key} className="flex justify-between">
                <span className="text-muted">Gateway · {s.name}</span>
                <span className="tabular-nums">${formatUsdc(gateway.balances?.[s.key] ?? 0n)}</span>
              </li>
            ))}
            {gateway.error && <li className="text-danger">Gateway balance unavailable right now.</li>}
          </ul>
        )}
      </Card>
    </Tilt>
  );
}
