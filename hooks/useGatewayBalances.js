"use client";
import { useQuery } from "@tanstack/react-query";
import { fetchGatewayBalances, totalOf } from "@/lib/gateway";
import { useNetwork } from "@/lib/network";

export function useGatewayBalances(address) {
  const { network } = useNetwork();
  const q = useQuery({
    queryKey: ["gateway-balances", network.id, address],
    queryFn: () => fetchGatewayBalances(network, address),
    enabled: !!address,
    refetchInterval: 10_000,
  });
  return { balances: q.data, total: totalOf(q.data), isLoading: q.isLoading, error: q.error, refetch: q.refetch };
}
