import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { http } from "wagmi";
import { NETWORKS } from "./chains";

const chains = [
  ...new Map(
    Object.values(NETWORKS).flatMap((n) => [n.arc, ...Object.values(n.sources).map((s) => s.chain), n.bridgeFrom]).map((c) => [c.id, c]),
  ).values(),
];

export const wagmiConfig = getDefaultConfig({
  appName: "FlashTap",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "flashtap-dev",
  chains,
  transports: Object.fromEntries(chains.map((c) => [c.id, http()])),
  ssr: true,
});
