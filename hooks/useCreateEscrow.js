"use client";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { encodeFunctionData, erc20Abi } from "viem";
import { ARC_USDC } from "@/lib/chains";
import { ensureChain } from "@/lib/ensureChain";
import { escrowAbi } from "@/lib/escrowAbi";
import { dealIdFromLogs, needUsdc, nextFundStep } from "@/lib/escrow";
import { useNetwork } from "@/lib/network";
import { sendCalls } from "@/lib/sendCalls";
import { GAS_RESERVE } from "./usePay";

// The client creates an escrow deal and locks the USDC in it: approve first if the allowance is short, then
// createDeal. A passkey wallet sends both as one batch; a browser wallet asks twice, reported through
// `onProgress({ step, total })`. Resolves to the new deal id.
export function useCreateEscrow() {
  const { address, connector, chainId } = useAccount();
  const { network } = useNetwork();
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const client = usePublicClient({ chainId: network.arc.id });

  return async function createEscrow({ freelancer, amount, dueDate, terms, onProgress = () => {} }) {
    const { escrow, arc } = network;
    await ensureChain(connector, arc.id, chainId, switchChainAsync);
    const create = { to: escrow, data: encodeFunctionData({ abi: escrowAbi, functionName: "createDeal", args: [freelancer, amount, dueDate, terms] }) };
    const usdc = { address: ARC_USDC, abi: erc20Abi };
    const [allowance, balance] = await Promise.all([
      client.readContract({ ...usdc, functionName: "allowance", args: [address, escrow] }),
      client.readContract({ ...usdc, functionName: "balanceOf", args: [address] }),
    ]);
    // Passkey wallets send sponsored user operations, so they need no USDC kept back for gas.
    const passkey = connector.id === "circlePasskey";
    // No wallet prompt for a deal the client can't cover.
    const short = needUsdc(balance, amount, passkey ? 0n : GAS_RESERVE);
    if (short) throw new Error(short);
    const calls =
      nextFundStep(allowance, amount) === "approve"
        ? [{ to: ARC_USDC, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [escrow, amount] }) }, create]
        : [create];
    // A dry run first, so a refusal (e.g. the due date just passed) comes back with the contract's reason.
    const check = (call) => client.call({ account: address, to: call.to, data: call.data });

    let sent = false; // the create itself has gone out: from here the deal may exist
    let receipt;
    let step = 0;
    const wait = async (hash, isCreate) => {
      if (isCreate) sent = true;
      return (receipt = await client.waitForTransactionReceipt({ hash }));
    };
    if (passkey) {
      onProgress({ step: 0, total: 1 });
      if (calls.length === 1) await check(create);
    }
    try {
      const hash = await sendCalls({
        connector,
        calls,
        writeOne: async (call) => {
          onProgress({ step: step++, total: calls.length });
          await check(call);
          return sendTransactionAsync({ ...call, chainId: arc.id });
        },
        waitOne: (hash) => wait(hash, step === calls.length),
      });
      // A passkey wallet sends the batch without waiting here.
      if (passkey) await wait(hash, true);
      if (receipt.status !== "success") throw new Error("Transaction reverted");
    } catch (e) {
      // A browser wallet's create that never went out locked nothing, even if the approve went through. A passkey
      // batch can fail after it was sent, so it never gets this.
      if (!sent && !passkey) throw Object.assign(e, { nothingLocked: true });
      if (!sent) throw e;
      // Once the create is sent, the deal may exist: say so, so the user doesn't create it twice.
      if (e.message === "Transaction reverted") throw e;
      throw new Error("Sent, but couldn't confirm it. Check the Escrow list before creating it again.");
    }
    const id = dealIdFromLogs(receipt.logs, { escrow, client: address });
    if (id === null) throw new Error("No deal was created. Check the Escrow list before trying again.");
    return id;
  };
}
