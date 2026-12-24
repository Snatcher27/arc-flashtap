"use client";
import { useState } from "react";
import { useAccount, useDeployContract, usePublicClient, useSwitchChain } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Check, Copy } from "lucide-react";
import { ARC_USDC, NETWORKS } from "@/lib/chains";
import { ensureChain } from "@/lib/ensureChain";
import { errorReason } from "@/lib/errorReason";
import { escrowAbi } from "@/lib/escrowAbi";
import { useNetwork } from "@/lib/network";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Highlight from "./ui/Highlight";

const { arc, explorer } = NETWORKS.testnet;

// Deploys FlashTapEscrow from the owner's browser wallet, which becomes both owner and arbiter.
export default function EscrowDeploy() {
  const { address, connector, chainId } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { network, setNetwork } = useNetwork();
  const { switchChainAsync } = useSwitchChain();
  const { deployContractAsync } = useDeployContract();
  const client = usePublicClient({ chainId: arc.id });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hash, setHash] = useState(null);
  const [deployed, setDeployed] = useState(null);
  const [copied, setCopied] = useState(false);

  // Also used to check again after a lost receipt, so a slow RPC never leads to a second deploy.
  async function confirm(tx) {
    const receipt = await client.waitForTransactionReceipt({ hash: tx });
    if (receipt.status !== "success") {
      setHash(null);
      throw new Error("The deploy transaction reverted.");
    }
    setDeployed(receipt.contractAddress);
  }

  async function run() {
    setBusy(true);
    setError("");
    try {
      let tx = hash;
      if (!tx) {
        await ensureChain(connector, arc.id, chainId, switchChainAsync);
        const { escrowBytecode } = await import("@/lib/escrowBytecode");
        tx = await deployContractAsync({ chainId: arc.id, abi: escrowAbi, bytecode: escrowBytecode, args: [ARC_USDC, address, address] });
        setHash(tx);
      }
      await confirm(tx);
    } catch (e) {
      setError(errorReason(e));
    }
    setBusy(false);
  }

  async function copy() {
    await navigator.clipboard?.writeText(deployed);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function body() {
    if (network.id !== "testnet")
      return (
        <>
          <p className="text-fg">Escrow is on Arc Testnet only for now</p>
          <Button className="mt-4 w-full" onClick={() => setNetwork("testnet")}>Switch to Testnet</Button>
        </>
      );
    if (deployed)
      return (
        <>
          <p className="text-sm text-muted">Escrow deployed at</p>
          <a href={`${explorer}/address/${deployed}`} target="_blank" rel="noreferrer" className="mt-1 block break-all font-mono text-fg underline">{deployed}</a>
          <Button variant="secondary" className="mt-4 w-full" onClick={copy}>
            {copied ? <><Check size={18} /> Copied</> : <><Copy size={18} /> Copy</>}
          </Button>
        </>
      );
    if (!address) return <Button className="w-full" onClick={openConnectModal}>Connect wallet to deploy</Button>;
    if (connector?.id === "circlePasskey") return <p className="text-fg">Use a browser wallet to deploy.</p>;
    return (
      <>
        <p className="text-sm text-muted">Owner and arbiter (your wallet)</p>
        <p className="mt-1 break-all font-mono text-fg">{address}</p>
        <Button className="mt-4 w-full" loading={busy} onClick={run}>{hash ? "Check again" : "Deploy"}</Button>
        {hash && (
          <a href={`${explorer}/tx/${hash}`} target="_blank" rel="noreferrer" className="mt-3 block text-center text-sm text-muted underline">View transaction</a>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-display font-extrabold">Deploy <Highlight>escrow</Highlight></h1>
      <p className="mt-1 text-muted">Puts the FlashTap escrow contract on Arc Testnet.</p>
      <Card className="mt-6">{body()}</Card>
    </div>
  );
}
