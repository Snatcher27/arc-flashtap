"use client";
import { useState } from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { usePaidCheck } from "@/hooks/usePaidCheck";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { chooseSource, maxFeeFor } from "@/lib/gateway";
import { formatUsdc } from "@/lib/money";
import { NETWORKS } from "@/lib/chains";
import { useNetwork } from "@/lib/network";
import { useGatewayBalances } from "@/hooks/useGatewayBalances";
import { passkeyCapabilities } from "@/lib/passkey";
import InvoiceView from "./InvoiceView";
import { useUsdcBalances } from "@/hooks/useUsdcBalances";
import { GAS_RESERVE } from "@/hooks/usePay";
import AddressView from "./ui/AddressView";
import Avatar from "./ui/Avatar";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Steps from "./ui/Steps";

const FLOW = {
  gateway: [["switching", "Switch to Arc"], ["signing", "Sign payment"], ["attesting", "Circle Gateway attests"], ["minting", "Mint USDC on Arc"]],
  direct: [["switching", "Switch to Arc"], ["minting", "Send USDC on Arc"]],
};
const ORDER = ["switching", "signing", "attesting", "minting", "done"];

function stepsFor(path, step) {
  const at = ORDER.indexOf(step);
  return FLOW[path].map(([key, label]) => {
    const i = ORDER.indexOf(key);
    return { label, state: i < at ? "done" : i === at ? "active" : "todo" };
  });
}

export default function PayConfirm({ state, onPay, onBack, invoice = null, name = "", fromBlock = null }) {
  const { req, step, error } = state;
  const { address, connector } = useAccount();
  const caps = passkeyCapabilities(connector?.id === "circlePasskey");
  const { openConnectModal } = useConnectModal();
  const { network } = useNetwork();
  const gw = useGatewayBalances(address);
  const wallet = useUsdcBalances(address);
  const [picked, setPicked] = useState(null);
  // A shared link can be opened again after it was paid; a chirp or QR comes from the merchant's live screen.
  const paid = usePaidCheck(state.source === "link" ? req : null, fromBlock);

  const busy = step !== "confirm";
  const fee = maxFeeFor(req.amount);
  const need = req.amount + fee;
  const wrongNetwork = req.network !== network.id;
  const choice = gw.balances ? chooseSource(gw.balances, req.amount) : null;
  const options = [
    ...Object.values(caps.gatewayPay ? network.sources : {}).map((s) => ({
      id: `gw:${s.key}`, path: "gateway", sourceKey: s.key, label: `Gateway · ${s.name}`, hint: s.key === "arc" ? "Your Circle Gateway balance on Arc" : `USDC on ${s.name}, sent to Arc by Circle Gateway`, balance: gw.balances?.[s.key] ?? 0n,
      ok: (gw.balances?.[s.key] ?? 0n) >= need,
    })),
    { id: "direct", path: "direct", label: "Arc wallet", hint: "USDC already in your wallet on Arc", balance: wallet.balances.arc ?? 0n, ok: (wallet.balances.arc ?? 0n) >= req.amount + (caps.gatewayPay ? GAS_RESERVE : 0n) },
  ];
  const fallback = caps.gatewayPay && choice?.ok ? `gw:${choice.sourceKey}` : options.find((o) => o.id === "direct" && o.ok)?.id ?? null;
  const selected = options.find((o) => o.id === (picked ?? fallback) && o.ok) ?? null;

  return (
    <Card className="ft-pop">
      {invoice && <InvoiceView invoice={invoice} />}
      <p className="text-sm text-muted">Pay</p>
      <p className="text-5xl font-bold tracking-tight">${formatUsdc(req.amount)}</p>
      {!invoice && req.note && <p className="mt-1 text-muted">“{req.note}”</p>}
      {!invoice && name && (
        <div className="mt-4 flex items-center gap-3">
          <Avatar address={req.to} size={40} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{name}</p>
            <p className="text-xs text-subtle">Name set by the person requesting. The address below is what counts.</p>
          </div>
        </div>
      )}
      <p className="mt-4 mb-2 text-sm text-muted">To this address. Check it matches the merchant&apos;s screen.</p>
      <AddressView address={req.to} />

      {wrongNetwork && (
        <p className="mt-4 rounded-2xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-danger" role="alert">
          This request is for {NETWORKS[req.network].label}. You are on {network.label}. Switch network at the top to pay it.
        </p>
      )}

      {!busy && paid.status === "paid" ? (
        <div className="mt-5 rounded-2xl border border-line bg-field p-4" role="status">
          <p className="flex items-center gap-2 font-semibold text-success"><CircleCheck size={20} /> Already paid</p>
          <p className="mt-1 text-sm text-muted">This request was paid on Arc. Paying again would send the money twice. If more is owed, ask for a new request.</p>
          <Link href={`/receipt?net=${network.id}&tx=${paid.payment.txHash}`} className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand font-semibold text-brand-fg hover:brightness-95">View receipt</Link>
          <Button variant="ghost" className="mt-2 w-full" onClick={onBack}>Back</Button>
        </div>
      ) : !address ? (
        <Button className="mt-5 w-full" onClick={openConnectModal}>Connect wallet to pay</Button>
      ) : busy ? (
        <div className="mt-5">
          <Steps steps={stepsFor(state.path, step)} />
        </div>
      ) : (
        <>
          <p className="mt-5 mb-2 text-sm text-muted">Pay from</p>
          <div className="space-y-2" role="radiogroup" aria-label="Pay from">
            {options.map((o) => (
              <button key={o.id} role="radio" aria-checked={selected?.id === o.id} disabled={!o.ok} onClick={() => setPicked(o.id)}
                className={`flex min-h-12 w-full items-center justify-between rounded-2xl border px-4 text-left text-sm disabled:opacity-40 ${selected?.id === o.id ? "border-accent text-fg" : "border-line text-muted"}`}>
                <span className="py-2">
                  <span className="block">{o.label}</span>
                  <span className="block text-xs text-subtle">{o.hint}</span>
                </span>
                <span className="font-mono">${formatUsdc(o.balance)}</span>
              </button>
            ))}
          </div>
          {!caps.gatewayPay && <p className="mt-3 text-sm text-muted">Paying with USDC from other chains needs a browser wallet for now. Your passkey wallet pays from Arc, with no gas fee.</p>}
          {caps.gatewayPay && choice && !choice.ok && (
            <p className="mt-3 text-sm text-warn">
              {choice.reason === "split"
                ? "Your USDC across chains adds up to enough, but no single chain holds it all. Add more on one chain, or pay from your Arc wallet."
                : "Not enough USDC on your other chains. Add funds, or pay from your Arc wallet."}
            </p>
          )}
          <p className="mt-3 text-xs text-subtle">
            {selected?.path === "gateway"
              ? `Circle Gateway fee up to $${formatUsdc(fee)}, added on top. ${name || invoice?.name || "They"} ${name || invoice?.name ? "gets" : "get"} exactly $${formatUsdc(req.amount)}.`
              : caps.gatewayPay ? "Network fee about $0.01, paid in USDC." : "No network fee: Circle sponsors gas for passkey wallets. If Circle can't, your wallet pays about $0.01."}
          </p>
          {paid.status === "unknown" && (
            <div className="mt-4 rounded-2xl border border-line bg-field p-4" role="alert">
              <p className="font-semibold text-warn">Couldn&apos;t check if this is already paid</p>
              <p className="mt-1 text-sm text-muted">Arc didn&apos;t answer in time. Check again, or ask the merchant before paying.</p>
              {paid.reason && <p className="mt-2 break-words font-mono text-xs text-subtle">Reason: {paid.reason}</p>}
              <Button variant="secondary" className="mt-3 w-full" onClick={paid.retry}>Check again</Button>
            </div>
          )}
          {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
          <Button className="mt-5 w-full" disabled={!selected || wrongNetwork || paid.status === "checking"} onClick={() => onPay(selected)}>
            {paid.status === "checking" ? `Checking it isn't paid yet…${paid.progress > 0 && paid.progress < 1 ? ` ${Math.round(paid.progress * 100)}%` : ""}` : `${paid.status === "unknown" ? "Pay anyway" : "Pay"} $${formatUsdc(req.amount)}`}
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={onBack}>Cancel</Button>
        </>
      )}
    </Card>
  );
}
