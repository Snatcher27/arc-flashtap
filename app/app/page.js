import Link from "next/link";
import { Ear, ShieldCheck, Store, Users, Wallet } from "lucide-react";
import ActivityList from "@/components/ActivityList";
import BalanceCard from "@/components/BalanceCard";
import PasskeyCard from "@/components/PasskeyCard";
import TodayCard from "@/components/TodayCard";

const ACTIONS = [
  { href: "/pay", label: "Pay", hint: "Listen or scan", Icon: Ear },
  { href: "/request", label: "Escrow", hint: "Safe pay for work", Icon: ShieldCheck },
  { href: "/merchant", label: "Merchant", hint: "Get paid live", Icon: Store },
  { href: "/split", label: "Split bill", hint: "Everyone pays their share", Icon: Users },
  { href: "/funds", label: "Add funds", hint: "Gateway & bridge", Icon: Wallet },
];

export default function Home() {
  return (
    <div className="space-y-6">
      <BalanceCard />
      <PasskeyCard />
      <div className="grid grid-cols-2 gap-3">
        {ACTIONS.map(({ href, label, hint, Icon }) => (
          <Link key={href} href={href} className="rounded-2xl border border-line bg-panel p-4 shadow-[0_8px_30px_rgb(0_0_0/0.06)] transition odd:last:col-span-2 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent">
            <Icon className="text-accent" size={26} />
            <div className="mt-3 font-semibold">{label}</div>
            <div className="text-xs text-subtle">{hint}</div>
          </Link>
        ))}
      </div>
      <TodayCard />
      <ActivityList />
    </div>
  );
}
