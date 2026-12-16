"use client";
import { useAccount } from "wagmi";
import { Fingerprint } from "lucide-react";
import { passkeyBlocked } from "@/lib/passkey";
import { useNetwork } from "@/lib/network";
import Button from "./ui/Button";
import Card from "./ui/Card";

// A passkey wallet exists on Arc Testnet only: on Mainnet, block the screens instead of letting
// someone request or receive real USDC at an address this app cannot spend from.
export default function PasskeyGuard({ children }) {
  const { connector } = useAccount();
  const { network, setNetwork } = useNetwork();
  const reason = passkeyBlocked(connector?.id === "circlePasskey", network.id);
  if (!reason) return children;
  return (
    <Card className="text-center">
      <Fingerprint className="mx-auto text-accent" size={40} />
      <p className="mt-3 text-zinc-200">{reason}</p>
      <Button className="mt-4 w-full" onClick={() => setNetwork("testnet")}>Switch to Testnet</Button>
      <p className="mt-3 text-xs text-zinc-500">Or disconnect the passkey wallet from the account menu to use a browser wallet on Mainnet.</p>
    </Card>
  );
}
