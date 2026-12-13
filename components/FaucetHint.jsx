"use client";
import { useNetwork } from "@/lib/network";

export default function FaucetHint() {
  const { network } = useNetwork();
  if (!network.faucet) return null;
  return (
    <p className="text-center text-sm text-zinc-500">
      Need test USDC?{" "}
      <a href={network.faucet} target="_blank" rel="noopener noreferrer" className="text-accent underline">Circle faucet</a>
    </p>
  );
}
