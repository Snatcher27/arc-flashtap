import { afterEach, describe, it, expect, vi } from "vitest";
import { concat, encodeFunctionData, getAddress, hashTypedData, numberToHex, pad, toHex } from "viem";
import { NETWORKS } from "./chains";
import { gatewayMinterAbi } from "./abis";
import {
  buildBurnIntent,
  burnIntentTypedData,
  chooseSource,
  decodeMintInput,
  fetchGatewayBalances,
  maxFeeFor,
  submitTransfer,
  waitForAttestation,
} from "./gateway";

const T = NETWORKS.testnet;
const M = NETWORKS.mainnet;
const payer = "0x52908400098527886E0F7030069857D2E4169EE7";
const merchant = "0xde709f2102306220921060314715629080e2fb77";
const MERCHANT = "0xde709f2102306220921060314715629080e2fb77".replace(/^0x/, "0x");

afterEach(() => vi.unstubAllGlobals());

describe("maxFeeFor", () => {
  it("follows the sample policy", () => {
    expect(maxFeeFor(5_000000n)).toBe(500000n);
    expect(maxFeeFor(20_000000n)).toBe(2_010000n);
  });
});

describe("buildBurnIntent", () => {
  const args = { sourceKey: "baseSepolia", payer, recipient: merchant, value: 5_000000n, requestId: "0x0a1b2c3d" };

  it("embeds the request id in a fresh salt", () => {
    const a = buildBurnIntent(T, args);
    const b = buildBurnIntent(T, args);
    expect(a.spec.salt.startsWith("0x0a1b2c3d")).toBe(true);
    expect(a.spec.salt).toHaveLength(66);
    expect(a.spec.salt).not.toBe(b.spec.salt);
  });

  it("targets Arc via the network's Gateway contracts", () => {
    const t = buildBurnIntent(T, args);
    expect(t.spec.sourceDomain).toBe(6);
    expect(t.spec.destinationDomain).toBe(26);
    expect(t.spec.sourceContract).toBe(T.gatewayWallet);
    expect(t.spec.destinationContract).toBe(T.gatewayMinter);
    expect(t.spec.sourceToken).toBe(T.sources.baseSepolia.usdc);
    expect(t.spec.destinationToken).toBe(T.sources.arc.usdc);
    expect(t.spec.destinationRecipient).toBe(merchant);
    expect(t.spec.sourceDepositor).toBe(payer);
    expect(t.spec.sourceSigner).toBe(payer);
    expect(t.maxFee).toBe(500000n);

    const m = buildBurnIntent(M, { ...args, sourceKey: "base" });
    expect(m.spec.sourceContract).toBe(M.gatewayWallet);
    expect(m.spec.destinationContract).toBe(M.gatewayMinter);
  });
});

describe("burnIntentTypedData", () => {
  it("is valid EIP-712 for BurnIntent", () => {
    const td = burnIntentTypedData(buildBurnIntent(T, { sourceKey: "arc", payer, recipient: merchant, value: 1n, requestId: "0x00000001" }));
    expect(td.primaryType).toBe("BurnIntent");
    expect(td.domain).toEqual({ name: "GatewayWallet", version: "1" });
    expect(td.message.spec.destinationRecipient).toBe(pad(merchant.toLowerCase(), { size: 32 }));
    expect(() => hashTypedData(td)).not.toThrow();
  });
});

describe("chooseSource", () => {
  it("prefers arc, then the largest chain that covers value + fee", () => {
    expect(chooseSource({ arc: 0n, baseSepolia: 6_000000n, fuji: 0n }, 5_000000n)).toEqual({ ok: true, sourceKey: "baseSepolia" });
    expect(chooseSource({ arc: 6_000000n, baseSepolia: 9_000000n, fuji: 0n }, 5_000000n)).toEqual({ ok: true, sourceKey: "arc" });
    expect(chooseSource({ arc: 0n, baseSepolia: 6_000000n, fuji: 8_000000n }, 5_000000n)).toEqual({ ok: true, sourceKey: "fuji" });
  });

  it("explains why it cannot pay", () => {
    expect(chooseSource({ arc: 3_000000n, baseSepolia: 3_000000n, fuji: 0n }, 5_000000n)).toEqual({ ok: false, reason: "split" });
    expect(chooseSource({ arc: 0n, baseSepolia: 0n, fuji: 0n }, 5_000000n)).toEqual({ ok: false, reason: "insufficient" });
    // exactly the value but not the fee
    expect(chooseSource({ arc: 5_000000n }, 5_000000n)).toEqual({ ok: false, reason: "insufficient" });
  });
});

describe("fetchGatewayBalances", () => {
  it("maps API decimals to base units per source", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ token: "USDC", balances: [{ domain: 26, depositor: payer, balance: "0.368700" }] }) }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchGatewayBalances(T, payer)).toEqual({ arc: 368700n, baseSepolia: 0n, fuji: 0n });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${T.gatewayApi}/balances`);
    expect(JSON.parse(init.body).sources.map((s) => s.domain).sort((a, b) => a - b)).toEqual([1, 6, 26]);
  });

  it("throws on API errors", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 500, text: async () => "boom" }));
    await expect(fetchGatewayBalances(T, payer)).rejects.toThrow(/500/);
  });
});

describe("submitTransfer / waitForAttestation", () => {
  it("posts the signed intent with stringified bigints", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => [{ transferId: "t1", attestation: "0xaa", signature: "0xbb" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const intent = buildBurnIntent(T, { sourceKey: "arc", payer, recipient: merchant, value: 2_000000n, requestId: "0x00000001" });
    expect(await submitTransfer(T, intent, "0xsig")).toEqual({ transferId: "t1", attestation: "0xaa", signature: "0xbb" });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body[0].signature).toBe("0xsig");
    expect(body[0].burnIntent.spec.value).toBe("2000000");
    expect(body[0].burnIntent.spec.destinationRecipient).toBe(pad(merchant.toLowerCase(), { size: 32 }));
  });

  it("polls until the attestation appears", async () => {
    const replies = [{ status: "PENDING" }, { status: "CONFIRMED", attestation: "0xaa", signature: "0xbb" }];
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => replies.shift() })));
    expect(await waitForAttestation(T, "t1", { intervalMs: 1 })).toEqual({ attestation: "0xaa", signature: "0xbb" });
  });

  it("rejects on FAILED and on timeout", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ status: "FAILED" }) }));
    await expect(waitForAttestation(T, "t1", { intervalMs: 1 })).rejects.toThrow(/failed/i);
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ status: "PENDING" }) }));
    await expect(waitForAttestation(T, "t1", { intervalMs: 5, timeoutMs: 20 })).rejects.toThrow(/timed out/i);
  });
});

// --- calldata fixtures built from the documented byte layout ---
const u32 = (n) => numberToHex(n, { size: 4 });
const b32 = (hex) => pad(hex, { size: 32 });
function transferSpec({ sourceDomain, recipient, value, salt }) {
  return concat([
    "0xca85def7", u32(1), u32(sourceDomain), u32(26),
    b32(T.gatewayWallet), b32(T.gatewayMinter), b32(T.sources.arc.usdc), b32(T.sources.arc.usdc),
    b32(payer), b32(recipient), b32(payer), b32("0x00"),
    numberToHex(value, { size: 32 }), salt, u32(0),
  ]);
}
function attestation(spec) {
  return concat(["0xff6fb334", numberToHex(2n ** 256n - 1n, { size: 32 }), u32((spec.length - 2) / 2), spec]);
}
const mintCall = (payload) => encodeFunctionData({ abi: gatewayMinterAbi, functionName: "gatewayMint", args: [payload, "0x1234"] });
const salt = (id) => pad(id, { size: 32, dir: "right" });

describe("decodeMintInput", () => {
  it("reads domain, recipient, value and request id from a single attestation", () => {
    const input = mintCall(attestation(transferSpec({ sourceDomain: 6, recipient: merchant, value: 5_000000n, salt: salt("0x0a1b2c3d") })));
    expect(decodeMintInput(input, merchant)).toEqual({ sourceDomain: 6, recipient: getAddress(merchant), depositor: getAddress(payer), value: 5_000000n, requestId: "0x0a1b2c3d" });
  });

  it("reads the source depositor (the payer)", () => {
    const input = mintCall(attestation(transferSpec({ sourceDomain: 6, recipient: merchant, value: 1n, salt: salt("0x0a1b2c3d") })));
    expect(decodeMintInput(input, merchant).depositor).toBe(getAddress(payer));
  });

  it("picks the attestation for the recipient from a set", () => {
    const other = attestation(transferSpec({ sourceDomain: 1, recipient: payer, value: 1n, salt: salt("0x11111111") }));
    const mine = attestation(transferSpec({ sourceDomain: 26, recipient: MERCHANT, value: 7n, salt: salt("0x22222222") }));
    const set = concat(["0x1e12db71", u32(2), other, mine]);
    expect(decodeMintInput(mintCall(set), merchant)).toMatchObject({ sourceDomain: 26, value: 7n, requestId: "0x22222222" });
  });

  it("returns null for garbage or other functions", () => {
    expect(decodeMintInput("0xdeadbeef", merchant)).toBeNull();
    expect(decodeMintInput(mintCall("0x00112233"), merchant)).toBeNull();
    expect(decodeMintInput(toHex("hello"), merchant)).toBeNull();
  });
});

describe("totalOf", () => {
  it("sums per-chain balances", async () => {
    const { totalOf } = await import("./gateway");
    expect(totalOf({ arc: 1n, baseSepolia: 2_000000n, fuji: 0n })).toBe(2_000001n);
    expect(totalOf({})).toBe(0n);
    expect(totalOf(undefined)).toBe(0n);
  });
});
