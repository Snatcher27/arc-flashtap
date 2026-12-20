"use client";
import { useState } from "react";
import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useDisconnect } from "wagmi";
import { Check, ChevronDown, Copy, LogOut, UserPen } from "lucide-react";
import { shortAddress } from "@/lib/format";
import { formatUsdc } from "@/lib/money";
import { useProfile } from "@/hooks/useProfile";
import { useUsdcBalances } from "@/hooks/useUsdcBalances";
import Avatar from "./ui/Avatar";
import Sheet from "./ui/Sheet";

function AccountSheet({ address, open, onClose }) {
  const { name, photo } = useProfile();
  const { balances } = useUsdcBalances(address);
  const { disconnect } = useDisconnect();
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard?.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  const action = "flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-field px-2 py-3 text-sm font-semibold text-fg transition hover:border-accent";

  return (
    <Sheet open={open} onClose={onClose} title="Your wallet">
      <div className="text-center">
        <Avatar address={address} photo={photo} size={88} className="mx-auto" />
        <p className="mt-3 text-xl font-bold">{name || shortAddress(address)}</p>
        {name && <p className="font-mono text-sm text-muted">{shortAddress(address)}</p>}
        {balances.arc != null && <p className="mt-1 text-muted">{formatUsdc(balances.arc)} USDC</p>}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3">
        <Link href="/profile" onClick={onClose} className={action}>
          <UserPen size={20} className="text-accent" /> {name || photo ? "Edit profile" : "Set profile"}
        </Link>
        <button onClick={copy} className={action}>
          {copied ? <Check size={20} className="text-success" /> : <Copy size={20} className="text-accent" />} {copied ? "Copied" : "Copy address"}
        </button>
        <button onClick={() => { disconnect(); onClose(); }} className={action}>
          <LogOut size={20} className="text-danger" /> Disconnect
        </button>
      </div>
    </Sheet>
  );
}

// Header wallet button: connect when signed out; when signed in, your photo opens a sheet with profile, copy and disconnect.
export default function AccountButton() {
  const [open, setOpen] = useState(false);
  const { photo } = useProfile();
  return (
    <ConnectButton.Custom>
      {({ account, mounted, openConnectModal }) => {
        if (!mounted) return <span className="h-10 w-16" aria-hidden />;
        if (!account)
          return (
            <button onClick={openConnectModal} aria-label="Connect wallet" className="min-h-10 whitespace-nowrap rounded-xl bg-accent px-4 text-sm font-bold text-accent-fg hover:brightness-110">
              Connect
            </button>
          );
        return (
          <>
            <button onClick={() => setOpen(true)} aria-label="Your wallet and profile"
              className="flex min-h-10 items-center gap-1 rounded-xl border border-line bg-panel py-1 pr-2 pl-1 hover:border-accent">
              <Avatar address={account.address} photo={photo} size={30} />
              <ChevronDown size={16} className="text-muted" />
            </button>
            <AccountSheet address={account.address} open={open} onClose={() => setOpen(false)} />
          </>
        );
      }}
    </ConnectButton.Custom>
  );
}
