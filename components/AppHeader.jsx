"use client";
import Link from "next/link";
import { useNetwork } from "@/lib/network";
import { APP_HOME } from "@/lib/routes";
import AccountButton from "./AccountButton";
import NetworkSwitch from "./NetworkSwitch";
import Logo from "./ui/Logo";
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
          <Logo size={32} />
          <span className="max-[359px]:sr-only">FlashTap</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <NetworkSwitch />
          <AccountButton />
        </div>
      </div>
    </header>
  );
}
