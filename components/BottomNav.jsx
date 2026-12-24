"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ear, Home, ShieldCheck, Store, Wallet } from "lucide-react";
import { APP_HOME, isTabActive } from "@/lib/routes";

const TABS = [
  { href: APP_HOME, label: "Home", Icon: Home },
  { href: "/pay", label: "Pay", Icon: Ear },
  { href: "/request", label: "Escrow", Icon: ShieldCheck },
  { href: "/merchant", label: "Merchant", Icon: Store },
  { href: "/funds", label: "Funds", Icon: Wallet },
];

export default function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-x border-t border-line bg-panel/95 shadow-[0_-8px_30px_rgb(0_0_0/0.06)] pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Main">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ href, label, Icon }) => {
          const active = isTabActive(href, path);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${active ? "font-semibold text-fg" : "text-muted"}`}>
                <span className={`rounded-full px-3 py-0.5 ${active ? "bg-brand text-brand-fg" : ""}`}>
                  <Icon size={22} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
