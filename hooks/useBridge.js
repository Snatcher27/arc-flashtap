"use client";
import { useCallback, useReducer, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { BRIDGE_ROUTES, bridgeAmount, bridgeStepsReducer, initialBridgeSteps } from "@/lib/bridge";
import { saveLabel } from "@/lib/activity";
import { isUserRejection } from "@/lib/payFlow";
import { useNetwork } from "@/lib/network";

// Circle Bridge Kit (CCTP v2): USDC from another chain into the user's own wallet on Arc.
export function useBridge() {
  const { connector, address } = useAccount();
  const { network } = useNetwork();
  const [steps, dispatch] = useReducer(bridgeStepsReducer, initialBridgeSteps);
  const [status, setStatus] = useState("idle"); // idle | running | done | error
  const [error, setError] = useState(null);
  const [canRetry, setCanRetry] = useState(false);
  const last = useRef(null); // { kit, adapter, result } kept for retry

  const settle = useCallback(
    (result) => {
      last.current = { ...last.current, result };
      if (result.state === "success") {
        const mint = result.steps?.find((s) => /mint/i.test(s.name ?? ""));
        saveLabel(address, mint?.txHash, "Bridge");
        setStatus("done");
        return;
      }
      dispatch({ type: "FAIL" });
      const failed = result.steps?.find((s) => s.state === "error");
      setError(failed?.errorMessage || "The bridge stopped before finishing. You can retry.");
      setCanRetry(true);
      setStatus("error");
    },
    [address],
  );

  const run = useCallback(
    async (work) => {
      setError(null);
      setCanRetry(false);
      setStatus("running");
      try {
        settle(await work());
      } catch (e) {
        dispatch({ type: "FAIL" });
        setError(isUserRejection(e) ? "Cancelled in wallet" : e.shortMessage || e.message);
        setStatus("error");
      }
    },
    [settle],
  );

  const bridge = useCallback(
    ({ from, value }) =>
      run(async () => {
        dispatch({ type: "START" });
        const [{ BridgeKit }, { createViemAdapterFromProvider }] = await Promise.all([
          import("@circle-fin/bridge-kit"),
          import("@circle-fin/adapter-viem-v2"),
        ]);
        const adapter = await createViemAdapterFromProvider({ provider: await connector.getProvider() });
        const kit = new BridgeKit();
        kit.on("*", (p) => dispatch({ type: "STEP", method: p.method, values: p.values }));
        last.current = { kit, adapter };
        return kit.bridge({
          from: { adapter, chain: from },
          // Forwarder: Circle attests and mints on Arc, so the user needs no Arc gas and never switches to Arc.
          to: { recipientAddress: address, chain: BRIDGE_ROUTES[network.id].to, useForwarder: true },
          amount: bridgeAmount(value),
        });
      }),
    [run, connector, network.id, address],
  );

  const retry = useCallback(() => {
    const { kit, adapter, result } = last.current ?? {};
    if (kit && result) run(() => kit.retry(result, { from: adapter, to: adapter }));
  }, [run]);

  const reset = useCallback(() => {
    last.current = null;
    setError(null);
    setCanRetry(false);
    setStatus("idle");
    dispatch({ type: "RESET" });
  }, []);

  return { bridge, retry, reset, steps, status, error, canRetry };
}
