"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import { ChevronDown } from "lucide-react";
import { formatUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { useUsdcBalances } from "@/hooks/useUsdcBalances";
import { useGatewayBalances } from "@/hooks/useGatewayBalances";
import Card from "./ui/Card";

export default function BalanceCard() {
  const { address } = useAccount();
  const { network } = useNetwork();
  const wallet = useUsdcBalances(address);
  const gateway = useGatewayBalances(address);
  const [open, setOpen] = useState(false);
  const arc = wallet.balances.arc ?? 0n;

  if (!address) {
    return (
      <Card className="bg-gradient-to-br from-zinc-900 to-black">
        <p className="text-sm text-zinc-400">Total USDC</p>
        <p className="mt-1 text-4xl font-bold">—</p>
        <p className="mt-2 text-xs text-zinc-500">Connect a wallet to see your Arc and Gateway balance.</p>
      </Card>
    );
  }

  return (
    <Card className="bg-gradient-to-br from-zinc-900 to-black">
      <button onClick={() => setOpen((o) => !o)} className="w-full text-left" aria-expanded={open}>
        <p className="text-sm text-zinc-400">Total USDC · {network.label}</p>
        <p className="mt-1 text-4xl font-bold tabular-nums">${formatUsdc(arc + gateway.total)}</p>
        <div className="mt-3 flex gap-4 text-sm">
          <span><span className="text-zinc-500">Arc wallet </span>${formatUsdc(arc)}</span>
          <span><span className="text-zinc-500">Gateway </span>${formatUsdc(gateway.total)}</span>
          <ChevronDown size={18} className={`ml-auto text-zinc-500 transition ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && (
        <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
          {Object.values(network.sources).map((s) => (
            <li key={s.key} className="flex justify-between">
              <span className="text-zinc-400">Gateway · {s.name}</span>
              <span className="tabular-nums">${formatUsdc(gateway.balances?.[s.key] ?? 0n)}</span>
            </li>
          ))}
          {gateway.error && <li className="text-red-400">Gateway balance unavailable right now.</li>}
        </ul>
      )}
    </Card>
  );
}
