"use client";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { encodeFunctionData, parseEventLogs } from "viem";
import { ensureChain } from "@/lib/ensureChain";
import { escrowAbi } from "@/lib/escrowAbi";
import { useNetwork } from "@/lib/network";
import { sendCalls } from "@/lib/sendCalls";

// Writes an escrow invoice on-chain from the freelancer's wallet. Resolves to the new deal id.
export function useCreateEscrow() {
  const { address, connector, chainId } = useAccount();
  const { network } = useNetwork();
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const client = usePublicClient({ chainId: network.arc.id });

  return async function createEscrow({ amount, dueDate, terms }) {
    const { escrow, arc } = network;
    await ensureChain(connector, arc.id, chainId, switchChainAsync);
    const data = encodeFunctionData({ abi: escrowAbi, functionName: "createInvoice", args: [amount, dueDate, terms] });
    let sent = false;
    let receipt;
    const wait = async (hash) => {
      sent = true;
      return (receipt = await client.waitForTransactionReceipt({ hash }));
    };
    try {
      const hash = await sendCalls({
        connector,
        calls: [{ to: escrow, data }],
        writeOne: (call) => sendTransactionAsync({ ...call, chainId: arc.id }),
        waitOne: wait,
      });
      // A passkey wallet sends without waiting here.
      if (!receipt) await wait(hash);
      if (receipt.status !== "success") throw new Error("Transaction reverted");
    } catch (e) {
      // Once sent, the invoice may exist: say so, so the user doesn't create it twice.
      if (!sent || e.message === "Transaction reverted") throw e;
      throw new Error("Sent, but couldn't confirm it. Check the Escrow list before creating it again.");
    }
    // One passkey transaction can carry other wallets' operations too: take only our own invoice.
    const [log] = parseEventLogs({ abi: escrowAbi, eventName: "InvoiceCreated", logs: receipt.logs }).filter(
      (l) => l.address.toLowerCase() === escrow.toLowerCase() && l.args.freelancer.toLowerCase() === address.toLowerCase(),
    );
    if (!log) throw new Error("No invoice was created. Check the Escrow list before trying again.");
    return Number(log.args.id);
  };
}
