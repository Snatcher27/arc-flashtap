import { connectorsForWallets, getDefaultWallets } from "@rainbow-me/rainbowkit";
import { createConfig, http } from "wagmi";
import { NETWORKS } from "./chains";
import { passkeyConnector } from "./passkeyConnector";

const chains = [
  ...new Map(
    Object.values(NETWORKS).flatMap((n) => [n.arc, ...Object.values(n.sources).map((s) => s.chain), n.bridgeFrom]).map((c) => [c.id, c]),
  ).values(),
];

const appName = "FlashTap";
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "flashtap-dev";

export const wagmiConfig = createConfig({
  connectors: [...connectorsForWallets(getDefaultWallets().wallets, { appName, projectId }), passkeyConnector()],
  chains,
  transports: Object.fromEntries(chains.map((c) => [c.id, http()])),
  ssr: true,
});
