"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useAccount, useConfig, useSignTypedData, useSwitchChain, useWriteContract } from "wagmi";
import { readContract, waitForTransactionReceipt } from "wagmi/actions";
import { ARC_USDC } from "@/lib/chains";
import { erc20Abi, gatewayMinterAbi } from "@/lib/abis";
import { buildBurnIntent, burnIntentTypedData, submitTransfer, waitForAttestation } from "@/lib/gateway";
import { initialPay, isUserRejection, payReducer } from "@/lib/payFlow";
import { saveLabel } from "@/lib/activity";
import { decodeRequest } from "@/lib/payload";
import { tagSuffix } from "@/lib/tag";
import { errorReason } from "@/lib/errorReason";
import { ensureChain } from "@/lib/ensureChain";
import { reportPayment } from "@/lib/reportPayment";
import { useNetwork } from "@/lib/network";
import { startListening } from "@/lib/sound";

export const GAS_RESERVE = 10_000n; // 0.01 USDC: Arc gas is paid in USDC

export function usePay() {
  const [state, dispatch] = useReducer(payReducer, initialPay);
  const { address, chainId, connector } = useAccount();
  const { network } = useNetwork();
  const config = useConfig();
  const { switchChainAsync } = useSwitchChain();
  const { signTypedDataAsync } = useSignTypedData();
  const { writeContractAsync } = useWriteContract();
  const stopRef = useRef(null);
  const [micOn, setMicOn] = useState(false);

  const stopListening = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setMicOn(false);
  }, []);
  useEffect(() => stopListening, [stopListening]);

  const listen = useCallback(async () => {
    stopListening();
    stopRef.current = await startListening((bytes) => {
      const req = decodeRequest(bytes);
      if (req) dispatch({ type: "HEARD", req });
    });
    setMicOn(true);
    dispatch({ type: "LISTEN" });
  }, [stopListening]);

  const pay = useCallback(
    async ({ path, sourceKey }) => {
      const req = state.req;
      dispatch({ type: "CONFIRM", network: network.id, path });
      if (!req || req.network !== network.id) return;
      stopListening();
      const arc = network.arc;
      try {
        await ensureChain(connector, arc.id, chainId, switchChainAsync);
        // Passkey wallets send sponsored user operations, so they need no USDC kept back for gas.
        const reserve = connector?.id === "circlePasskey" ? 0n : GAS_RESERVE;
        const arcBalance = await readContract(config, { chainId: arc.id, address: ARC_USDC, abi: erc20Abi, functionName: "balanceOf", args: [address] });
        if (reserve > 0n && arcBalance < reserve) return dispatch({ type: "GAS_LOW" });
        if (path === "direct" && arcBalance < req.amount + reserve) throw new Error("Not enough USDC in your Arc wallet");
        dispatch({ type: "SWITCHED" });

        let hash;
        let t0;
        if (path === "gateway") {
          const intent = buildBurnIntent(network, { sourceKey, payer: address, recipient: req.to, value: req.amount, requestId: req.id });
          const sig = await signTypedDataAsync(burnIntentTypedData(intent));
          dispatch({ type: "SIGNED" });
          const sent = await submitTransfer(network, intent, sig);
          const att = sent.attestation && sent.signature ? sent : await waitForAttestation(network, sent.transferId);
          dispatch({ type: "ATTESTED" });
          // Some wallets hop chains while signing; make sure it is back on Arc for the mint.
          await ensureChain(connector, arc.id, arc.id, switchChainAsync);
          hash = await writeContractAsync({ chainId: arc.id, address: network.gatewayMinter, abi: gatewayMinterAbi, functionName: "gatewayMint", args: [att.attestation, att.signature] });
        } else {
          hash = await writeContractAsync({ chainId: arc.id, address: ARC_USDC, abi: erc20Abi, functionName: "transfer", args: [req.to, req.amount], dataSuffix: tagSuffix(req.id) });
        }
        t0 = performance.now();
        const receipt = await waitForTransactionReceipt(config, { chainId: arc.id, hash });
        if (receipt.status !== "success") throw new Error("Transaction reverted");
        saveLabel(address, hash, path === "gateway" ? "Sound Pay · Gateway" : "Sound Pay");
        dispatch({ type: "MINTED", txHash: hash, settledMs: Math.round(performance.now() - t0) });
        reportPayment({ net: network.id, tx: hash, source: state.source });
      } catch (e) {
        if (isUserRejection(e)) dispatch({ type: "REJECTED", passkey: connector?.id === "circlePasskey" });
        else dispatch({ type: "FAILED", message: errorReason(e) });
      }
    },
    [state.req, state.source, network, chainId, address, connector, config, switchChainAsync, signTypedDataAsync, writeContractAsync, stopListening],
  );

  return { state, dispatch, listen, stopListening, micOn, pay };
}
