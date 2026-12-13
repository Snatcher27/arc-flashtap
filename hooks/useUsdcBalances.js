"use client";
import { useReadContracts } from "wagmi";
import { erc20Abi } from "@/lib/abis";
import { useNetwork } from "@/lib/network";

// Wallet USDC per source chain, always via the 6-decimal ERC-20 balanceOf.
export function useUsdcBalances(address) {
  const { network } = useNetwork();
  const sources = Object.values(network.sources);
  const q = useReadContracts({
    allowFailure: true,
    contracts: sources.map((s) => ({ address: s.usdc, abi: erc20Abi, functionName: "balanceOf", args: [address], chainId: s.chain.id })),
    query: { enabled: !!address, refetchInterval: 10_000 },
  });
  const balances = Object.fromEntries(sources.map((s, i) => [s.key, q.data?.[i]?.result ?? 0n]));
  return { balances, isLoading: q.isLoading, refetch: q.refetch };
}
