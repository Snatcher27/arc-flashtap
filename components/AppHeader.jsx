"use client";
import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Zap } from "lucide-react";
import { useNetwork } from "@/lib/network";
import { APP_HOME } from "@/lib/routes";
import NetworkSwitch from "./NetworkSwitch";
import ThemeToggle from "./ThemeToggle";

export default function AppHeader() {
  const { network } = useNetwork();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur">
      {network.id === "mainnet" && (
        <div className="bg-red-600 py-1 text-center text-xs font-bold tracking-wide text-white">MAINNET · real USDC</div>
      )}
      <div className="mx-auto flex h-16 max-w-md items-center justify-between gap-2 px-4">
        <Link href={APP_HOME} className="flex min-h-11 items-center gap-2 text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-accent-fg"><Zap size={18} /></span>
          FlashTap
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <NetworkSwitch />
          <ConnectButton chainStatus="none" showBalance={false} accountStatus="avatar" />
        </div>
      </div>
    </header>
  );
}
