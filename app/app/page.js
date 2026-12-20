import Link from "next/link";
import { Ear, QrCode, Store, Users, Wallet } from "lucide-react";
import ActivityList from "@/components/ActivityList";
import BalanceCard from "@/components/BalanceCard";
import PasskeyCard from "@/components/PasskeyCard";
import ProfileCard from "@/components/ProfileCard";
import TodayCard from "@/components/TodayCard";

const ACTIONS = [
  { href: "/pay", label: "Pay", hint: "Listen or scan", Icon: Ear },
  { href: "/request", label: "Request", hint: "Chirp, QR or link", Icon: QrCode },
  { href: "/merchant", label: "Merchant", hint: "Get paid live", Icon: Store },
  { href: "/split", label: "Split bill", hint: "Everyone pays their share", Icon: Users },
  { href: "/funds", label: "Add funds", hint: "Gateway & bridge", Icon: Wallet },
];

export default function Home() {
  return (
    <div className="space-y-6">
      <ProfileCard />
      <BalanceCard />
      <PasskeyCard />
      <div className="grid grid-cols-2 gap-3">
        {ACTIONS.map(({ href, label, hint, Icon }) => (
          <Link key={href} href={href} className="rounded-3xl border border-line bg-panel p-4 transition odd:last:col-span-2 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent">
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
