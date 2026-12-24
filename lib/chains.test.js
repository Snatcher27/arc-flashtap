import { describe, it, expect } from "vitest";
import { isAddress } from "viem";
import { NETWORKS, chainByDomain } from "./chains";

describe("networks", () => {
  it("finds sources by gateway domain per network", () => {
    expect(chainByDomain("testnet", 26).key).toBe("arc");
    expect(chainByDomain("testnet", 6).chain.id).toBe(84532);
    expect(chainByDomain("mainnet", 6).chain.id).toBe(8453);
    expect(chainByDomain("mainnet", 1)).toBeUndefined();
    expect(chainByDomain("testnet", 99)).toBeUndefined();
  });

  it("has the verified mainnet values", () => {
    expect(NETWORKS.mainnet.arc.id).toBe(5042);
    expect(NETWORKS.testnet.arc.id).toBe(5042002);
    expect(NETWORKS.mainnet.gatewayMinter).toBe("0x2222222d7164433c4C09B0b0D809a9b52C04C205");
    expect(NETWORKS.mainnet.gatewayApi).toBe("https://gateway-api.circle.com/v1");
  });

  it("uses valid, network-specific contract addresses", () => {
    for (const net of Object.values(NETWORKS)) {
      expect(isAddress(net.gatewayWallet)).toBe(true);
      expect(isAddress(net.gatewayMinter)).toBe(true);
      for (const s of Object.values(net.sources)) expect(isAddress(s.usdc)).toBe(true);
    }
    expect(NETWORKS.testnet.gatewayWallet).not.toBe(NETWORKS.mainnet.gatewayWallet);
    expect(NETWORKS.testnet.gatewayMinter).not.toBe(NETWORKS.mainnet.gatewayMinter);
  });

  it("escrow is null on mainnet until an outside review", () => {
    expect(NETWORKS.mainnet.escrow).toBeNull();
  });

  it("escrow is a valid address or null on testnet", () => {
    const { escrow } = NETWORKS.testnet;
    expect(escrow === null || isAddress(escrow)).toBe(true);
  });
});
