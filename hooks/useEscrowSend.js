"use client";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { encodeFunctionData } from "viem";
import { NETWORKS } from "@/lib/chains";
import { ensureChain } from "@/lib/ensureChain";
import { escrowAbi } from "@/lib/escrowAbi";
import { reportPayment } from "@/lib/reportPayment";
import { sendCalls } from "@/lib/sendCalls";

const FUNCTION = { submit: "submitWork", release: "release", claim: "claim", refund: "refund", dispute: "dispute", propose: "proposeSplit", agree: "proposeSplit", fallback: "fallbackSplit", resolve: "resolve" };
// The actions that can pay the freelancer. A split proposal only does when it matches; /stats rejects it otherwise.
const PAYS = new Set(["release", "claim", "agree", "propose", "resolve", "fallback"]);

// Sends one escrow action from the connected wallet on the link's network. `arg` is the work or reason text, or the
// freelancer's share in bps; for resolve it is [bps, verdict].
export function useEscrowSend(net) {
  const { address, connector, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const { escrow, arc } = NETWORKS[net];
  const client = usePublicClient({ chainId: arc.id });

  function callFor(action, id, arg) {
    const extra = action === "resolve" ? arg : action === "submit" || action === "dispute" || action === "propose" || action === "agree" ? [arg] : [];
    return { to: escrow, data: encodeFunctionData({ abi: escrowAbi, functionName: FUNCTION[action], args: [BigInt(id), ...extra] }) };
  }

  // A dry run first, so a revert (e.g. the due date just passed) comes back with the contract's reason.
  const check = (call) => client.call({ account: address, to: call.to, data: call.data });

  return async function send({ action, id, arg }) {
    await ensureChain(connector, arc.id, chainId, switchChainAsync);
    const main = callFor(action, id, arg);
    if (connector.id === "circlePasskey") await check(main);
    try {
      const hash = await sendCalls({
        connector,
        calls: [main],
        writeOne: async (call) => {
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
      if (e.message === "Transaction reverted" || e.message === "Payment reverted") await check(main);
      throw e;
    }
  };
}
