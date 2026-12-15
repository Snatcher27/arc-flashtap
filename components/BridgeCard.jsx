"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import { passkeyCapabilities } from "@/lib/passkey";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { CheckCircle2 } from "lucide-react";
import { BRIDGE_ROUTES, bridgeAmountError } from "@/lib/bridge";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { useBridge } from "@/hooks/useBridge";
import AmountField from "./ui/AmountField";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Steps from "./ui/Steps";

export default function BridgeCard() {
  const { address, connector } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const routes = BRIDGE_ROUTES[network.id].from;
  const [fromId, setFromId] = useState(routes[0].id);
  const [amount, setAmount] = useState("");
  const { bridge, retry, reset, steps, status, error, canRetry } = useBridge();

  const from = routes.find((r) => r.id === fromId) ?? routes[0];
  const parsed = parseUsdc(amount);
  const amountError = parsed.ok ? bridgeAmountError(parsed.value) : null;
  const busy = status === "running";

  if (!passkeyCapabilities(connector?.id === "circlePasskey").bridge)
    return (
      <Card>
        <h2 className="text-lg font-semibold">Bridge to Arc</h2>
        <p className="mt-1 text-sm text-zinc-400">Bridging needs a wallet on the source chain. Passkey wallets live on Arc only, so use a browser wallet to bridge, then send to your Arc address.</p>
      </Card>
    );

  return (
    <Card>
      <h2 className="text-lg font-semibold">Bridge to Arc</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Move USDC from another chain into your Arc wallet with Circle Bridge Kit (CCTP).
      </p>

      {status === "done" ? (
        <div className="mt-5 text-center">
          <CheckCircle2 className="mx-auto text-emerald-400" size={44} />
          <p className="mt-2 font-semibold">${formatUsdc(parsed.ok ? parsed.value : 0n)} sent to Arc</p>
          <p className="text-sm text-zinc-400">Minus Circle&apos;s relay fee. It shows in your Arc balance within a minute.</p>
          <Button variant="secondary" className="mt-4 w-full" onClick={() => { reset(); setAmount(""); }}>Bridge again</Button>
        </div>
      ) : status === "idle" ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Bridge from">
            {routes.map((r) => (
              <button key={r.id} role="radio" aria-checked={r.id === from.id} onClick={() => setFromId(r.id)}
                className={`min-h-11 rounded-full border px-4 text-sm ${r.id === from.id ? "border-accent text-accent" : "border-line text-zinc-300"}`}>
                {r.name}
              </button>
            ))}
          </div>
          <div className="mt-4">
            <AmountField value={amount} onChange={setAmount} />
          </div>
          {amountError && <p className="mt-2 text-sm text-amber-300">{amountError}</p>}
          <p className="mt-3 text-xs text-zinc-500">
            You approve and send on {from.name}; Circle then mints on Arc for you, so you need no gas on Arc.
            Circle&apos;s relay fee (a few cents) comes out of the amount.
          </p>
          {!address ? (
            <Button className="mt-5 w-full" onClick={openConnectModal}>Connect wallet</Button>
          ) : (
            <Button className="mt-5 w-full" disabled={!parsed.ok || !!amountError} onClick={() => bridge({ from: from.id, value: parsed.value })}>
              Bridge from {from.name}
            </Button>
          )}
        </>
      ) : (
        <div className="mt-5">
          <p className="mb-3 text-sm text-zinc-400">${formatUsdc(parsed.ok ? parsed.value : 0n)} from {from.name} → {network.arc.name}</p>
          <Steps steps={steps.map((s) => ({ label: s.label, state: s.state }))} />
          {error && <p className="mt-4 text-sm text-red-400" role="alert">{error}</p>}
          {status === "error" && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              {canRetry ? <Button onClick={retry}>Retry</Button> : <span />}
              <Button variant="secondary" onClick={reset}>Start over</Button>
            </div>
          )}
          {busy && <p className="mt-4 text-xs text-zinc-500">Circle&apos;s attestation can take a minute on testnet.</p>}
        </div>
      )}
    </Card>
  );
}
