import { defineChain } from "viem";
import { avalancheFuji, base, baseSepolia, mainnet, sepolia } from "viem/chains";

export const USDC_DECIMALS = 6;
export const ARC_USDC = "0x3600000000000000000000000000000000000000";

// Native gas token is USDC (18 decimals natively); FlashTap only reads the 6-decimal ERC-20 interface.
const usdcGas = { name: "USDC", symbol: "USDC", decimals: 18 };

export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: usdcGas,
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.io"] } },
  blockExplorers: { default: { name: "Arc Explorer", url: "https://explorer.testnet.arc.io" } },
  testnet: true,
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
});

export const arcMainnet = defineChain({
  id: 5042,
  name: "Arc",
  nativeCurrency: usdcGas,
  rpcUrls: { default: { http: ["https://rpc.mainnet.arc.io"] } },
  blockExplorers: { default: { name: "Arc Explorer", url: "https://explorer.arc.io" } },
});

const arcSource = (chain) => ({ key: "arc", name: chain.name, chain, domain: 26, usdc: ARC_USDC });

export const NETWORKS = {
  testnet: {
    id: "testnet",
    label: "Testnet",
    arc: arcTestnet,
    explorer: "https://explorer.testnet.arc.io",
    explorerApi: "https://explorer.testnet.arc.io/api/v2",
    gatewayApi: "https://gateway-api-testnet.circle.com/v1",
    gatewayWallet: "0x0077777d7EBA4688BDeF3E311b846F25870A19B9",
    gatewayMinter: "0x0022222ABE238Cc2C7Bb1f21003F0a260052475B",
    sources: {
      arc: arcSource(arcTestnet),
      baseSepolia: { key: "baseSepolia", name: "Base Sepolia", chain: baseSepolia, domain: 6, usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e" },
      fuji: { key: "fuji", name: "Avalanche Fuji", chain: avalancheFuji, domain: 1, usdc: "0x5425890298aed601595a70ab815c96711a31bc65" },
    },
    bridgeFrom: sepolia,
    faucet: "https://faucet.circle.com",
    escrow: "0x990920169dfe938385d190f0a4e81838f822763e", // FlashTapEscrow address, set after the owner deploys it from /escrow/deploy
  },
  mainnet: {
    id: "mainnet",
    label: "Mainnet",
    arc: arcMainnet,
    explorer: "https://explorer.arc.io",
    explorerApi: null, // explorer API answered 403 on 2026-12-13; history comes from RPC logs
    gatewayApi: "https://gateway-api.circle.com/v1",
    gatewayWallet: "0x77777777Dcc4d5A8B6E418Fd04D8997ef11000eE",
    gatewayMinter: "0x2222222d7164433c4C09B0b0D809a9b52C04C205",
    sources: {
      arc: arcSource(arcMainnet),
      base: { key: "base", name: "Base", chain: base, domain: 6, usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
    },
    bridgeFrom: mainnet,
    faucet: null,
    escrow: null, // stays null until an outside review
  },
};

export function chainByDomain(network, domain) {
  return Object.values(NETWORKS[network].sources).find((s) => s.domain === domain);
}
