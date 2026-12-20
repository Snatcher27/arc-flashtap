import { describe, expect, it } from "vitest";
import { TransactionReceiptNotFoundError, concat, encodeAbiParameters, encodeEventTopics, encodeFunctionData, getAddress, numberToHex, pad, parseAbiItem, zeroAddress } from "viem";
import { gatewayMinterAbi } from "./abis";
import { ARC_USDC, NETWORKS } from "./chains";
import { readReceipt, readReceiptRetry } from "./receipt";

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
function fakeClient({ logs, input = "0x", to = ARC_USDC, from = payer, throws = false, value = 0n }) {
  return {
    getTransactionReceipt: async () => {
      if (throws) throw throws === true ? new TransactionReceiptNotFoundError({ hash: "0x2" }) : throws;
      return { logs, blockNumber: 10n };
    },
    getTransaction: async () => ({ input, to, from, value }),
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

const USEROP = parseAbiItem("event UserOperationEvent(bytes32 indexed userOpHash, address indexed sender, address indexed paymaster, uint256 nonce, bool success, uint256 actualGasCost, uint256 actualGasUsed)");
const ENTRYPOINT = "0x0000000071727De22E5E9d8BAf0edAc6f37da032";
const userOpLog = (sender, success = true) => ({
  address: ENTRYPOINT,
  topics: encodeEventTopics({ abi: [USEROP], eventName: "UserOperationEvent", args: { userOpHash: pad("0x01"), sender, paymaster: zeroAddress } }),
  data: encodeAbiParameters(USEROP.inputs.filter((i) => !i.indexed), [0n, success, 1n, 1n]),
});

describe("readReceipt: only payments", () => {
  it("rejects a Gateway deposit (USDC pulled into the Gateway wallet)", async () => {
    const client = fakeClient({ logs: [transferLog(ARC_USDC, payer, T.gatewayWallet, 5_000000n)], to: T.gatewayWallet, input: "0x47e7ef24" });
    expect(await readReceipt(client, T, "0x3")).toBeNull();
  });
  it("rejects a USDC transfer made inside some other contract call (swap, transferFrom)", async () => {
    const client = fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 5_000000n)], to: "0x0000000000000000000000000000000000000def" });
    expect(await readReceipt(client, T, "0x4")).toBeNull();
  });
  it("accepts a passkey payment: a successful user operation whose sender sent the USDC", async () => {
    const client = fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 1_000000n), userOpLog(payer)], to: ENTRYPOINT });
    expect(await readReceipt(client, T, "0x5")).toMatchObject({ kind: "transfer", from: getAddress(payer), value: 1_000000n });
  });
  it("rejects a user operation that reverted, or a transfer by someone other than the sender", async () => {
    expect(await readReceipt(fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 1n), userOpLog(payer, false)], to: ENTRYPOINT }), T, "0x6")).toBeNull();
    expect(await readReceipt(fakeClient({ logs: [transferLog(ARC_USDC, merchant, payer, 1n), userOpLog(payer)], to: ENTRYPOINT }), T, "0x7")).toBeNull();
  });
});

describe("readReceipt: native USDC send", () => {
  it("accepts a plain native USDC send from the payer to the payee (Arc logs it at the USDC address)", async () => {
    const client = fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 2_000000n)], to: merchant, value: 2n * 10n ** 18n });
    expect(await readReceipt(client, T, "0x8")).toMatchObject({ kind: "transfer", to: getAddress(merchant), value: 2_000000n });
  });
  it("rejects a contract call that happens to carry native value", async () => {
    const client = fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 2_000000n)], to: merchant, input: "0xd6febde8", value: 1n });
    expect(await readReceipt(client, T, "0x9")).toBeNull();
  });
});

describe("readReceipt: RPC failures are not 'not a payment'", () => {
  it("throws when the RPC fails, instead of returning null", async () => {
    const client = fakeClient({ logs: [], throws: new Error("HTTP request failed. Status: 429") });
    await expect(readReceipt(client, T, "0x3")).rejects.toThrow("429");
  });

  it("throws when a later call (getTransaction) fails", async () => {
    const client = { ...fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 1n)] }), getTransaction: async () => { throw new Error("fetch failed"); } };
    await expect(readReceipt(client, T, "0x4")).rejects.toThrow("fetch failed");
  });
});

describe("readReceiptRetry", () => {
  it("retries a failing RPC and returns the receipt once it answers", async () => {
    let calls = 0;
    const good = fakeClient({ logs: [transferLog(ARC_USDC, payer, merchant, 2_500000n)] });
    const client = { ...good, getTransactionReceipt: async (a) => { if (++calls < 3) throw new Error("timeout"); return good.getTransactionReceipt(a); } };
    const r = await readReceiptRetry(client, T, "0xabc", { tries: 3, wait: () => Promise.resolve() });
    expect(r.value).toBe(2_500000n);
    expect(calls).toBe(3);
  });

  it("gives up after the last try and throws", async () => {
    const client = fakeClient({ logs: [], throws: new Error("down") });
    await expect(readReceiptRetry(client, T, "0x5", { tries: 3, wait: () => Promise.resolve() })).rejects.toThrow("down");
  });

  it("does not retry a definite answer (unknown hash)", async () => {
    let calls = 0;
    const client = { ...fakeClient({ logs: [] }), getTransactionReceipt: async () => { calls++; throw new TransactionReceiptNotFoundError({ hash: "0x6" }); } };
    expect(await readReceiptRetry(client, T, "0x6", { tries: 3, wait: () => Promise.resolve() })).toBeNull();
    expect(calls).toBe(1);
  });
});
