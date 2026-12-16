"use client";
import { useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { parseAbiItem } from "viem";
import { ARC_USDC } from "@/lib/chains";
import { fromBlockscout, fromLogs, labelsKey, subscribeLabels, toActivity } from "@/lib/activity";
import { useNetwork } from "@/lib/network";

const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const SPAN = 9_000n;
const CHUNKS = 3; // RPC fallback looks back ~27k blocks
const MAX_ITEMS = 20; // shown in the list
const MAX_SUMMARY = 100; // used for Today + CSV

async function viaExplorer(net, address) {
  const res = await fetch(`${net.explorerApi}/addresses/${address}/token-transfers?type=ERC-20`);
  if (!res.ok) throw new Error(`explorer ${res.status}`);
  return fromBlockscout((await res.json()).items ?? []);
}

async function viaLogs(client, address) {
  const latest = await client.getBlockNumber();
  const logs = [];
  for (let i = 0n; i < BigInt(CHUNKS) && logs.length < MAX_SUMMARY; i++) {
    const toBlock = latest - i * SPAN;
    const fromBlock = toBlock - SPAN + 1n > 0n ? toBlock - SPAN + 1n : 0n;
    const range = { address: ARC_USDC, event: TRANSFER, fromBlock, toBlock };
    const [sent, received] = await Promise.all([client.getLogs({ ...range, args: { from: address } }), client.getLogs({ ...range, args: { to: address } })]);
    logs.push(...sent, ...received);
  }
  const newest = [...logs].sort((a, b) => Number(b.blockNumber - a.blockNumber)).slice(0, MAX_SUMMARY * 2);
  const blocks = [...new Set(newest.map((l) => l.blockNumber))];
  const times = Object.fromEntries(
    await Promise.all(blocks.map(async (n) => [n.toString(), Number((await client.getBlock({ blockNumber: n })).timestamp)])),
  );
  return fromLogs(newest, times);
}

// Arc USDC history for `address`: Blockscout on testnet, RPC logs on mainnet or when the explorer fails.
export function useActivity(address) {
  const { network } = useNetwork();
  const client = usePublicClient({ chainId: network.arc.id });
  const q = useQuery({
    queryKey: ["activity", network.id, address],
    enabled: !!address && !!client,
    refetchInterval: 15_000,
    queryFn: async () => {
      if (network.explorerApi) {
        try {
          return { transfers: await viaExplorer(network, address), source: "explorer" };
        } catch {
          // fall through to RPC logs
        }
      }
      return { transfers: await viaLogs(client, address), source: "rpc" };
    },
  });

  const rawLabels = useSyncExternalStore(
    subscribeLabels,
    () => (address ? localStorage.getItem(labelsKey(address)) : null),
    () => null,
  );
  const all = useMemo(() => {
    let labels = {};
    try {
      labels = JSON.parse(rawLabels) ?? {};
    } catch {}
    return q.data && address ? toActivity(q.data.transfers, address, labels, network).slice(0, MAX_SUMMARY) : [];
  }, [q.data, address, rawLabels, network]);
  const items = useMemo(() => all.slice(0, MAX_ITEMS), [all]);

  return { items, all, source: q.data?.source ?? null, isLoading: q.isLoading, error: q.error };
}
