"use client";
import { useCallback } from "react";
import { useReadContract, useReadContracts } from "wagmi";
import { normalizeDeal } from "@/lib/escrow";
import { escrowAbi } from "@/lib/escrowAbi";
import { useNetwork } from "@/lib/network";

// Escrow deals where `address` is the freelancer or the client, read from contract state, newest first.
export function useEscrowDeals(address) {
  const { network } = useNetwork();
  const contract = { address: network.escrow, abi: escrowAbi, chainId: network.arc.id };
  const enabled = !!network.escrow && !!address;
  const list = useReadContract({ ...contract, functionName: "dealsOf", args: [address], query: { enabled } });
  const ids = enabled && list.data ? [...list.data].reverse() : [];
  const reads = useReadContracts({
    contracts: ids.map((id) => ({ ...contract, functionName: "getDeal", args: [id] })),
    query: { enabled: ids.length > 0 },
  });

  const deals = ids.flatMap((id, i) => {
    const result = reads.data?.[i]?.result;
    return result ? [{ id: Number(id), deal: normalizeDeal(result), notes: result[1] }] : [];
  });
  const { refetch: refetchList } = list;
  const { refetch: refetchDeals } = reads;
  const refresh = useCallback(async () => {
    const { data } = await refetchList();
    if (data?.length) await refetchDeals();
  }, [refetchList, refetchDeals]);

  const error = enabled && (list.isError || reads.isError || !!reads.data?.some((r) => r.status === "failure"));
  return { deals, loading: list.isFetching || reads.isFetching, error, refresh };
}
