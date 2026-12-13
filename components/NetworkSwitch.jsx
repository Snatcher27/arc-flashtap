"use client";
import { useState } from "react";
import { useNetwork } from "@/lib/network";
import Sheet from "./ui/Sheet";
import Button from "./ui/Button";

export default function NetworkSwitch() {
  const { network, setNetwork } = useNetwork();
  const [confirming, setConfirming] = useState(false);
  const isMain = network.id === "mainnet";
  return (
    <>
      <button
        onClick={() => (isMain ? setNetwork("testnet") : setConfirming(true))}
        className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${isMain ? "border-red-500 bg-red-500/15 text-red-300" : "border-line text-zinc-300"}`}
        aria-label={`Network: ${network.label}. Tap to switch.`}
      >
        {network.label}
      </button>
      <Sheet open={confirming} onClose={() => setConfirming(false)} title="Switch to Mainnet?">
        <p className="text-zinc-300">
          On Mainnet every payment moves <strong className="text-white">real USDC</strong>. Test payments and faucet funds only exist on Testnet.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => setConfirming(false)}>Stay on Testnet</Button>
          <Button variant="danger" onClick={() => { setNetwork("mainnet"); setConfirming(false); }}>Use Mainnet</Button>
        </div>
      </Sheet>
    </>
  );
}
