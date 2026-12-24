"use client";
import { useState } from "react";
import { useNetwork } from "@/lib/network";
import { useEscrowPending } from "@/hooks/useEscrowPending";
import Sheet from "./ui/Sheet";
import Button from "./ui/Button";

export default function NetworkSwitch() {
  const { network, setNetwork } = useNetwork();
  const [confirming, setConfirming] = useState(false);
  const isMain = network.id === "mainnet";
  // Not while an escrow payment is in flight: the switch would swap the screen out from under it.
  const { busy } = useEscrowPending();
  return (
    <>
      <button
        onClick={() => (isMain ? setNetwork("testnet") : setConfirming(true))}
        disabled={busy}
        className={`min-h-9 disabled:opacity-50 rounded-full border px-3 text-xs font-semibold ${isMain ? "border-red-500 bg-red-500/15 text-danger" : "border-line text-muted"}`}
        aria-label={`Network: ${network.label}. Tap to switch.`}
      >
        {network.label}
      </button>
      <Sheet open={confirming} onClose={() => setConfirming(false)} title="Switch to Mainnet?">
        <p className="text-muted">
          On Mainnet every payment moves <strong className="text-fg">real USDC</strong>. Test payments and faucet funds only exist on Testnet.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => setConfirming(false)}>Stay on Testnet</Button>
          <Button variant="danger" onClick={() => { setNetwork("mainnet"); setConfirming(false); }}>Use Mainnet</Button>
        </div>
      </Sheet>
    </>
  );
}
