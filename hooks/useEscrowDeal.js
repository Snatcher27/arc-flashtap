"use client";
import { useCallback } from "react";
import { useBlock, useReadContract } from "wagmi";
import { normalizeDeal } from "@/lib/escrow";
import { escrowAbi } from "@/lib/escrowAbi";
import { NETWORKS } from "@/lib/chains";

const UNSETTLED = new Set(["Open", "Funded", "Submitted", "Disputed"]);
const POLL_MS = 10_000;

// One escrow deal from contract state, plus chain time (latest block) for the time-based buttons.
// Polls every 10 s while the deal can still change; call refresh() after an action.
export function useEscrowDeal(net, id) {
  const network = NETWORKS[net];
  const enabled = !!network?.escrow && id > 0;
  const chainId = network?.arc.id;
  const read = useReadContract({
    address: network?.escrow ?? undefined,
    abi: escrowAbi,
    chainId,
    functionName: "getDeal",
    args: [BigInt(id || 0)],
    query: { enabled, refetchInterval: (q) => (q.state.data && !UNSETTLED.has(normalizeDeal(q.state.data).status) ? false : POLL_MS) },
  });
  const deal = read.data ? normalizeDeal(read.data) : null;
  const live = !deal || UNSETTLED.has(deal.status);
  const block = useBlock({ chainId, query: { enabled, refetchInterval: live ? POLL_MS : false } });

  const { refetch: refetchDeal } = read;
  const { refetch: refetchBlock } = block;
  const refresh = useCallback(() => Promise.all([refetchDeal(), refetchBlock()]), [refetchDeal, refetchBlock]);

  return {
    deal,
    notes: read.data?.[1] ?? null,
    proposals: deal ? { client: deal.clientProposal, freelancer: deal.freelancerProposal } : null,
    chainNow: block.data ? Number(block.data.timestamp) : null,
    loading: read.isLoading || (enabled && !block.data && block.isLoading),
    error: read.isError || block.isError,
    refresh,
  };
}
