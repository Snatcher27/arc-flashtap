"use client";
import { useState } from "react";
import { useAccount, useConfig, useSwitchChain, useWriteContract } from "wagmi";
import { passkeyCapabilities } from "@/lib/passkey";
import { waitForTransactionReceipt } from "wagmi/actions";
import { erc20Abi, gatewayWalletAbi } from "@/lib/abis";
import { formatUsdc, parseUsdc } from "@/lib/money";
import { useNetwork } from "@/lib/network";
import { useUsdcBalances } from "@/hooks/useUsdcBalances";
import { useGatewayBalances } from "@/hooks/useGatewayBalances";
import AmountField from "./ui/AmountField";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Steps from "./ui/Steps";
import { useToast } from "./ui/Toast";

const LABELS = ["Switch network", "Approve USDC", "Deposit to Gateway"];

export default function DepositCard() {
  const { address, chainId, connector } = useAccount();
  const { network } = useNetwork();
  const config = useConfig();
  const toast = useToast();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const wallet = useUsdcBalances(address);
  const gateway = useGatewayBalances(address);
  const [sourceKey, setSourceKey] = useState("arc");
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState(-1);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);

  const source = network.sources[sourceKey] ?? network.sources.arc;
  const parsed = parseUsdc(amount);
  const available = wallet.balances[source.key] ?? 0n;
  const tooMuch = parsed.ok && parsed.value > available;
  const busy = step >= 0 && !failed && !done;

  async function deposit() {
    setFailed(false);
    setDone(false);
    try {
      setStep(0);
      if (chainId !== source.chain.id) await switchChainAsync({ chainId: source.chain.id });
      setStep(1);
      const approve = await writeContractAsync({ chainId: source.chain.id, address: source.usdc, abi: erc20Abi, functionName: "approve", args: [network.gatewayWallet, parsed.value] });
      await waitForTransactionReceipt(config, { chainId: source.chain.id, hash: approve });
      setStep(2);
      // Never a plain transfer to the GatewayWallet — only deposit() credits the balance.
      const tx = await writeContractAsync({ chainId: source.chain.id, address: network.gatewayWallet, abi: gatewayWalletAbi, functionName: "deposit", args: [source.usdc, parsed.value] });
      await waitForTransactionReceipt(config, { chainId: source.chain.id, hash: tx });
      setDone(true);
      setAmount("");
      toast("Deposit sent to Gateway", "success");
      wallet.refetch();
      gateway.refetch();
    } catch (e) {
      setFailed(true);
      toast(/reject|denied/i.test(e.message) ? "Cancelled in wallet" : "Deposit failed", "error");
    }
  }

  const steps = LABELS.map((label, i) => ({
    label,
    state: step < 0 ? "todo" : done || i < step ? "done" : i === step ? (failed ? "error" : "active") : "todo",
  }));

  if (!passkeyCapabilities(connector?.id === "circlePasskey").deposit)
    return (
      <Card>
        <h2 className="text-lg font-semibold">Deposit to Gateway</h2>
        <p className="mt-1 text-sm text-zinc-400">Passkey wallets live on Arc only, so Gateway deposits from other chains need a browser wallet for now. Send USDC to your Arc address instead.</p>
      </Card>
    );

  return (
    <Card>
      <h2 className="text-lg font-semibold">Deposit to Gateway</h2>
      <p className="mt-1 text-sm text-zinc-400">Gateway turns USDC on any supported chain into one balance you can spend on Arc instantly.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Deposit from">
        {Object.values(network.sources).map((s) => (
          <button key={s.key} role="radio" aria-checked={s.key === source.key} onClick={() => setSourceKey(s.key)} disabled={busy}
            className={`min-h-11 rounded-full border px-4 text-sm ${s.key === source.key ? "border-accent text-accent" : "border-line text-zinc-300"}`}>
            {s.name}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-zinc-500">Wallet on {source.name}: ${formatUsdc(available)}</p>
      <div className="mt-3">
        <AmountField value={amount} onChange={setAmount} />
        {tooMuch && <p className="-mt-4 mb-2 text-sm text-red-400">More than your {source.name} balance.</p>}
      </div>
      <Button className="w-full" onClick={deposit} disabled={!address || !parsed.ok || tooMuch} loading={busy}>
        {address ? `Deposit from ${source.name}` : "Connect wallet first"}
      </Button>
      {step >= 0 && <div className="mt-5"><Steps steps={steps} /></div>}
      {done && source.key !== "arc" && (
        <p className="mt-4 text-sm text-zinc-400">Appears in your Gateway balance after {source.name} finalises — this can take several minutes.</p>
      )}
    </Card>
  );
}
