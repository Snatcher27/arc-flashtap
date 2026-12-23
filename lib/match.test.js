import { describe, expect, it } from "vitest";
import { matchPayment, restoreMerchantState, serializeMerchantState } from "./match";

const request = { network: "testnet", to: "0x52908400098527886E0F7030069857D2E4169EE7", amount: 5_000000n, id: "0x0a1b2c3d", note: "Chai" };
const gw = (over = {}) => ({ kind: "gateway", decoded: { requestId: "0x0a1b2c3d", recipient: request.to, value: 5_000000n, sourceDomain: 6, ...over } });

describe("matchPayment", () => {
  it("gateway mint with the request id matches", () => {
    expect(matchPayment(request, gw())).toBe(true);
    expect(matchPayment(request, gw({ requestId: "0x0A1B2C3D" }))).toBe(true);
  });
  it("gateway mint with another id and the same amount does not match", () => {
    expect(matchPayment(request, gw({ requestId: "0xffffffff" }))).toBe(false);
  });
  it("gateway mint to someone else or for less does not match", () => {
    expect(matchPayment(request, gw({ recipient: "0x0000000000000000000000000000000000000001" }))).toBe(false);
    expect(matchPayment(request, gw({ value: 4_999999n }))).toBe(false);
  });
  it("direct transfer of the exact amount matches; one unit less does not", () => {
    expect(matchPayment(request, { kind: "transfer", to: request.to.toLowerCase(), value: 5_000000n })).toBe(true);
    expect(matchPayment(request, { kind: "transfer", to: request.to, value: 4_999999n })).toBe(false);
  });
});

describe("merchant state", () => {
  it("round-trips the request and block with bigints", () => {
    const json = serializeMerchantState(request, 123456789n);
    expect(typeof json).toBe("string");
    expect(restoreMerchantState(json)).toEqual({ request, fromBlock: 123456789n });
  });
  it("returns null for corrupt or missing state", () => {
    expect(restoreMerchantState("{nope")).toBeNull();
    expect(restoreMerchantState(null)).toBeNull();
    expect(restoreMerchantState(JSON.stringify({ request: { to: "x" } }))).toBeNull();
  });
});

// --- scanForPayment with a fake RPC client ---
import { concat, encodeFunctionData, numberToHex, pad, zeroAddress } from "viem";
import { gatewayMinterAbi } from "./abis";
import { ARC_USDC, NETWORKS } from "./chains";
import { collectPayments, findPaid, scanForPayment } from "./match";
import { tagSuffix } from "./tag";

const T = NETWORKS.testnet;
const u32 = (n) => numberToHex(n, { size: 4 });
const b32 = (hex) => pad(hex, { size: 32 });
function mintInput({ sourceDomain, recipient, value, id }) {
  const spec = concat([
    "0xca85def7", u32(1), u32(sourceDomain), u32(26),
    b32(T.gatewayWallet), b32(T.gatewayMinter), b32(ARC_USDC), b32(ARC_USDC),
    b32(recipient), b32(recipient), b32(recipient), b32("0x00"),
    numberToHex(value, { size: 32 }), pad(id, { size: 32, dir: "right" }), u32(0),
  ]);
  const att = concat(["0xff6fb334", numberToHex(2n ** 256n - 1n, { size: 32 }), u32((spec.length - 2) / 2), spec]);
  return encodeFunctionData({ abi: gatewayMinterAbi, functionName: "gatewayMint", args: [att, "0x12"] });
}
function fakeClient({ mints = [], transfers = [] }) {
  return {
    getLogs: async ({ address }) =>
      address === T.gatewayMinter ? mints.map((m) => ({ transactionHash: m.hash })) : transfers.map((t) => ({ transactionHash: t.hash, args: t })),
    getTransaction: async ({ hash }) => ({ input: [...mints, ...transfers].find((m) => m.hash === hash)?.input ?? "0xa9059cbb" }),
  };
}

describe("scanForPayment", () => {
  it("finds the gateway mint for this request and names the source chain", async () => {
    const client = fakeClient({ mints: [{ hash: "0xm1", input: mintInput({ sourceDomain: 6, recipient: request.to, value: 5_000000n, id: request.id }) }] });
    expect(await scanForPayment(client, T, request, 1n, 2n)).toEqual({ kind: "gateway", sourceKey: "baseSepolia", txHash: "0xm1" });
  });

  it("ignores a gateway mint for another request even if its Transfer has the same amount", async () => {
    const client = fakeClient({
      mints: [{ hash: "0xm2", input: mintInput({ sourceDomain: 26, recipient: request.to, value: 5_000000n, id: "0xffffffff" }) }],
      transfers: [
        { hash: "0xm2", from: T.gatewayMinter, to: request.to, value: 5_000000n },
        { hash: "0xm3", from: zeroAddress, to: request.to, value: 5_000000n },
      ],
    });
    expect(await scanForPayment(client, T, request, 1n, 2n)).toBeNull();
  });

  const FROM = "0x0000000000000000000000000000000000000009";
  it("finds a direct USDC transfer tagged with this request", async () => {
    const client = fakeClient({ transfers: [{ hash: "0xt1", from: FROM, to: request.to, value: 5_000000n, input: "0xa9059cbb" + tagSuffix(request.id).slice(2) }] });
    expect(await scanForPayment(client, T, request, 1n, 2n)).toEqual({ kind: "transfer", sourceKey: "arc", txHash: "0xt1" });
  });

  it("does not call an untagged or other-tagged transfer of the same amount a payment of this request", async () => {
    const client = fakeClient({ transfers: [
      { hash: "0xt1", from: FROM, to: request.to, value: 5_000000n },
      { hash: "0xt2", from: FROM, to: request.to, value: 5_000000n, input: "0xa9059cbb" + tagSuffix("0x99999999").slice(2) },
    ] });
    expect(await scanForPayment(client, T, request, 1n, 2n)).toBeNull();
  });

  it("ignores a tagged transfer of a different amount", async () => {
    const client = fakeClient({ transfers: [{ hash: "0xt1", from: FROM, to: request.to, value: 4_000000n, input: "0xa9059cbb" + tagSuffix(request.id).slice(2) }] });
    expect(await scanForPayment(client, T, request, 1n, 2n)).toBeNull();
  });
});

describe("findPaid", () => {
  it("scans back from the latest block in 9k spans and stops at the first hit", async () => {
    const seen = [];
    const client = {
      getLogs: async ({ address, fromBlock, toBlock }) => {
        if (address === T.gatewayMinter) seen.push([fromBlock, toBlock]);
        const hit = address !== T.gatewayMinter && fromBlock <= 50_000n && toBlock >= 50_000n;
        return hit ? [{ transactionHash: "0xt9", args: { from: "0x0000000000000000000000000000000000000009", to: request.to, value: request.amount } }] : [];
      },
      getTransaction: async () => ({ input: "0xa9059cbb" + tagSuffix(request.id).slice(2) }),
    };
    expect(await findPaid(client, T, request, 100_000n)).toEqual({ kind: "transfer", sourceKey: "arc", txHash: "0xt9" });
    expect(seen[0]).toEqual([91_001n, 100_000n]);
    expect(seen.every(([f, t]) => t - f <= 8_999n)).toBe(true);
    expect(seen.some(([f]) => f < 30_000n)).toBe(false);
  });

  it("returns null after 200k blocks with nothing found, never below block 0", async () => {
    const seen = [];
    const client = { getLogs: async ({ fromBlock }) => (seen.push(fromBlock), []), getTransaction: async () => ({ input: "0x" }) };
    expect(await findPaid(client, T, request, 250_000n)).toBeNull();
    expect(seen.reduce((m, f) => (f < m ? f : m), 999_999n)).toBe(50_001n);
    expect(await findPaid(client, T, request, 5_000n)).toBeNull();
    expect(seen.at(-1)).toBe(0n);
  });
});

describe("collectPayments tags", () => {
  it("reads tags only for transfers whose value is asked for", async () => {
    const asked = [];
    const client = fakeClient({ transfers: [
      { hash: "0xt1", from: "0x0000000000000000000000000000000000000009", to: request.to, value: 5_000000n, input: "0xa9059cbb" + tagSuffix(request.id).slice(2) },
      { hash: "0xt2", from: "0x0000000000000000000000000000000000000009", to: request.to, value: 7_000000n },
    ] });
    const get = client.getTransaction;
    client.getTransaction = (a) => (asked.push(a.hash), get(a));
    const out = await collectPayments(client, T, request.to, 1n, 2n, { values: [5_000000n] });
    expect(out.find((p) => p.txHash === "0xt1").tags).toEqual([request.id]);
    expect(out.find((p) => p.txHash === "0xt2").tags).toBeUndefined();
    expect(asked).toEqual(["0xt1"]);
  });
});

describe("findPaid under RPC limits", () => {
  const paidLog = { transactionHash: "0xt9", args: { from: "0x0000000000000000000000000000000000000009", to: request.to, value: request.amount } };
  it("retries a span that hit the RPC limit and still finds the payment", async () => {
    let fails = 2;
    const client = {
      getLogs: async ({ address }) => {
        if (fails > 0) { fails--; throw new Error("Request exceeds defined limit."); }
        return address === T.gatewayMinter ? [] : [paidLog];
      },
      getTransaction: async () => ({ input: "0xa9059cbb" + tagSuffix(request.id).slice(2) }),
    };
    expect(await findPaid(client, T, request, 5_000n, { wait: async () => {} })).toMatchObject({ txHash: "0xt9" });
  });

  it("never has more than 2 spans in flight", async () => {
    let live = 0, peak = 0;
    const client = {
      getLogs: async () => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 2)); live--; return []; },
      getTransaction: async () => ({ input: "0x" }),
    };
    await findPaid(client, T, request, 100_000n);
    expect(peak).toBeLessThanOrEqual(4); // 2 spans x (mint + transfer logs)
  });

  it("throws when a span keeps failing, so the screen can say it couldn't check", async () => {
    const client = { getLogs: async () => { throw new Error("Request exceeds defined limit."); }, getTransaction: async () => ({}) };
    await expect(findPaid(client, T, request, 5_000n, { wait: async () => {} })).rejects.toThrow(/limit/);
  });
});

describe("findPaid from the link's creation block", () => {
  const hitAt = (block) => ({
    getLogs: async ({ address, fromBlock, toBlock }) => {
      seen.push([fromBlock, toBlock]);
      const hit = address !== T.gatewayMinter && fromBlock <= block && toBlock >= block;
      return hit ? [{ transactionHash: "0xt9", args: { from: "0x0000000000000000000000000000000000000009", to: request.to, value: request.amount } }] : [];
    },
    getTransaction: async () => ({ input: "0xa9059cbb" + tagSuffix(request.id).slice(2) }),
  });
  let seen;
  it("scans forward from the creation block and finds a payment older than the 200k lookback", async () => {
    seen = [];
    expect(await findPaid(hitAt(1_005_000n), T, request, 2_000_000n, { from: 1_000_000n })).toMatchObject({ txHash: "0xt9" });
    expect(seen[0]).toEqual([1_000_000n, 1_008_999n]);
    expect(seen.length).toBeLessThanOrEqual(4);
  });
  it("stops about a week of blocks after creation", async () => {
    seen = [];
    expect(await findPaid(hitAt(-1n), T, request, 9_000_000n, { from: 1_000_000n, wait: async () => {} })).toBeNull();
    const last = seen.reduce((m, [, t]) => (t > m ? t : m), 0n);
    expect(last).toBe(1_000_000n + 1_210_000n - 1n);
  });
  it("stops at the latest block for a fresh link", async () => {
    seen = [];
    await findPaid(hitAt(-1n), T, request, 1_020_000n, { from: 1_000_000n });
    expect(seen.reduce((m, [, t]) => (t > m ? t : m), 0n)).toBe(1_020_000n);
  });
  it("falls back to the last 200k blocks when the creation block is in the future", async () => {
    seen = [];
    await findPaid(hitAt(-1n), T, request, 500_000n, { from: 600_000n });
    expect(seen[0]).toEqual([491_001n, 500_000n]);
  });
});

describe("findPaid progress", () => {
  it("reports the share of spans done, ending at 1 when nothing is found", async () => {
    const seen = [];
    const client = { getLogs: async () => [], getTransaction: async () => ({ input: "0x" }) };
    await findPaid(client, T, request, 1_050_000n, { from: 1_000_000n, onProgress: (f) => seen.push(f) });
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.every((f, i) => f > 0 && f <= 1 && (i === 0 || f >= seen[i - 1]))).toBe(true);
    expect(seen.at(-1)).toBe(1);
  });
});

describe("findPaid retry budget", () => {
  it("rides out a rate limit that lasts five failed tries", async () => {
    let fails = 9; // each try sends 2 getLogs: tries 1-5 fail, try 6 gets through
    const waits = [];
    const client = {
      getLogs: async () => { if (fails > 0) { fails--; throw new Error("rate limit exceeded"); } return []; },
      getTransaction: async () => ({ input: "0x" }),
    };
    expect(await findPaid(client, T, request, 5_000n, { wait: async (i) => waits.push(i) })).toBeNull();
    expect(waits.length).toBeGreaterThanOrEqual(3);
  });
});
