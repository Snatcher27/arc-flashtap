import Link from "next/link";
import { Ear, QrCode, Store, Wallet } from "lucide-react";
import Card from "@/components/ui/Card";

const ACTIONS = [
  { href: "/pay", label: "Pay", hint: "Listen or scan", Icon: Ear },
  { href: "/request", label: "Request", hint: "Chirp, QR or link", Icon: QrCode },
  { href: "/merchant", label: "Merchant", hint: "Get paid live", Icon: Store },
  { href: "/funds", label: "Add funds", hint: "Gateway & bridge", Icon: Wallet },
];

export default function Home() {
  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-br from-zinc-900 to-black">
        <p className="text-sm text-zinc-400">Total USDC</p>
        <p className="mt-1 text-4xl font-bold">—</p>
        <p className="mt-2 text-xs text-zinc-500">Connect a wallet to see your Arc and Gateway balance.</p>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {ACTIONS.map(({ href, label, hint, Icon }) => (
          <Link key={href} href={href} className="rounded-3xl border border-line bg-panel p-4 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-accent">
            <Icon className="text-accent" size={26} />
            <div className="mt-3 font-semibold">{label}</div>
            <div className="text-xs text-zinc-500">{hint}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
