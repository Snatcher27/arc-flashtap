import { describe, expect, it } from "vitest";
import { concat, encodeAbiParameters, encodeEventTopics, encodeFunctionData, getAddress, numberToHex, pad, parseAbiItem, zeroAddress } from "viem";
import { gatewayMinterAbi } from "./abis";
import { ARC_USDC, NETWORKS } from "./chains";
import { readReceipt } from "./receipt";

const T = NETWORKS.testnet;
const payer = "0x52908400098527886E0F7030069857D2E4169EE7";
const merchant = "0xde709f2102306220921060314715629080e2fb77";
const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const u32 = (n) => numberToHex(n, { size: 4 });
const b32 = (hex) => pad(hex, { size: 32 });

function mintInput({ depositor, recipient, value }) {
  const spec = concat([
    "0xca85def7", u32(1), u32(6), u32(26),
    b32(T.gatewayWallet), b32(T.gatewayMinter), b32(ARC_USDC), b32(ARC_USDC),
    b32(depositor), b32(recipient), b32(depositor), b32("0x00"),
    numberToHex(value, { size: 32 }), pad("0x0a1b2c3d", { size: 32, dir: "right" }), u32(0),
  ]);
  const att = concat(["0xff6fb334", numberToHex(2n ** 256n - 1n, { size: 32 }), u32((spec.length - 2) / 2), spec]);
  return encodeFunctionData({ abi: gatewayMinterAbi, functionName: "gatewayMint", args: [att, "0x12"] });
}
const transferLog = (address, from, to, value) => ({
  address,
  topics: encodeEventTopics({ abi: [TRANSFER], eventName: "Transfer", args: { from, to } }),
  data: numberToHex(value, { size: 32 }),
});
const attestationLog = (recipient, value) => {
  const ev = gatewayMinterAbi.find((x) => x.type === "event" && x.name === "AttestationUsed");
  return {
    address: T.gatewayMinter,
    topics: encodeEventTopics({ abi: [ev], eventName: "AttestationUsed", args: { token: ARC_USDC, recipient, transferSpecHash: pad("0x01") } }),
    data: encodeAbiParameters(ev.inputs.filter((i) => !i.indexed), [6, b32(payer), b32(payer), value]),
  };
};
function fakeClient({ logs, input = "0x", throws = false }) {
  return {
    getTransactionReceipt: async () => {
      if (throws) throw new Error("not found");
      return { logs, blockNumber: 10n };
    },
    getTransaction: async () => ({ input }),
    getBlock: async () => ({ timestamp: 1765900000n }),
  };
}

describe("readReceipt", () => {
  it("reads a direct USDC transfer", async () => {
    const client = fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 2_500000n)] });
    expect(await readReceipt(client, T, "0xabc")).toEqual({
      kind: "transfer", from: getAddress(payer), to: getAddress(merchant), value: 2_500000n, sourceKey: "arc", time: 1765900000, txHash: "0xabc",
    });
  });

  it("reads a gateway mint with the depositor as from", async () => {
    const client = fakeClient({
      logs: [attestationLog(merchant, 5_000000n), transferLog(ARC_USDC, zeroAddress, merchant, 5_000000n)],
      input: mintInput({ depositor: payer, recipient: merchant, value: 5_000000n }),
    });
    expect(await readReceipt(client, T, "0xdef")).toEqual({
      kind: "gateway", from: getAddress(payer), to: getAddress(merchant), value: 5_000000n, sourceKey: "baseSepolia", time: 1765900000, txHash: "0xdef",
    });
  });

  it("returns null for a tx with only a non-USDC log", async () => {
    const client = fakeClient({ logs: [transferLog("0x0000000000000000000000000000000000000abc", payer, merchant, 1n)] });
    expect(await readReceipt(client, T, "0x1")).toBeNull();
  });

  it("returns null for an unknown hash", async () => {
    expect(await readReceipt(fakeClient({ logs: [], throws: true }), T, "0x2")).toBeNull();
  });
});
