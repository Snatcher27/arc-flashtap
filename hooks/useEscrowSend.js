"use client";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { encodeFunctionData, erc20Abi } from "viem";
import { ARC_USDC, NETWORKS } from "@/lib/chains";
import { ensureChain } from "@/lib/ensureChain";
import { escrowAbi } from "@/lib/escrowAbi";
import { nextFundStep } from "@/lib/escrow";
import { reportPayment } from "@/lib/reportPayment";
import { sendCalls } from "@/lib/sendCalls";

const FUNCTION = { cancel: "cancel", fund: "fund", submit: "submitWork", release: "release", claim: "claim", refund: "refund", dispute: "dispute", propose: "proposeSplit", agree: "proposeSplit", fallback: "fallbackSplit", resolve: "resolve" };
// The actions that can pay the freelancer. A split proposal only does when it matches; /stats rejects it otherwise.
const PAYS = new Set(["release", "claim", "agree", "propose", "resolve", "fallback"]);

// Sends one escrow action from the connected wallet on the link's network. `arg` is the work or reason text, or the
// freelancer's share in bps; for resolve it is [bps, verdict]. `onStep(i, total)` reports which call of a multi-call action is being sent.
export function useEscrowSend(net) {
  const { address, connector, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const { escrow, arc } = NETWORKS[net];
  const client = usePublicClient({ chainId: arc.id });

  async function callsFor(action, id, amount, arg) {
    const extra = action === "resolve" ? arg : action === "submit" || action === "dispute" || action === "propose" || action === "agree" ? [arg] : [];
    const main = { to: escrow, data: encodeFunctionData({ abi: escrowAbi, functionName: FUNCTION[action], args: [BigInt(id), ...extra] }) };
    if (action !== "fund") return [main];
    const allowance = await client.readContract({ address: ARC_USDC, abi: erc20Abi, functionName: "allowance", args: [address, escrow] });
    if (nextFundStep(allowance, amount) === "lock") return [main];
    return [{ to: ARC_USDC, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [escrow, amount] }) }, main];
  }

  // A dry run first, so a revert (e.g. the due date just passed) comes back with the contract's reason.
  const check = (call) => client.call({ account: address, to: call.to, data: call.data });

  return async function send({ action, id, amount, arg, onStep = () => {} }) {
    await ensureChain(connector, arc.id, chainId, switchChainAsync);
    const calls = await callsFor(action, id, amount, arg);
    const last = calls[calls.length - 1];
    let step = 0;
    if (connector.id === "circlePasskey") {
      onStep(0, 1);
      if (calls.length === 1) await check(last);
    }
    try {
      const hash = await sendCalls({
        connector,
        calls,
        writeOne: async (call) => {
          onStep(step++, calls.length);
          await check(call);
          return sendTransactionAsync({ ...call, chainId: arc.id });
        },
        waitOne: (hash) => client.waitForTransactionReceipt({ hash }),
      });
      if (connector.id === "circlePasskey") {
        const receipt = await client.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("Transaction reverted");
      }
      if (PAYS.has(action)) reportPayment({ net, tx: hash, source: "link" });
      return hash;
    } catch (e) {
      // A mined revert (browser wallet or passkey) carries no reason: replay the call to get the contract's own.
      // If the replay passes, the original error stands and escrowError words it for the deal.
      if (e.message === "Transaction reverted" || e.message === "Payment reverted") await check(last);
      throw e;
    }
  };
}
