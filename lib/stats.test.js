import { describe, expect, it } from "vitest";
import { encodeEventTopics, encodeAbiParameters, encodeFunctionData, erc20Abi, pad } from "viem";
import { NETWORKS, ARC_USDC } from "./chains";
import { gatewayMinterAbi } from "./abis";
import { tagSuffix } from "./tag";
import { classifyPayment, recordCommands, summarize } from "./stats";

const net = NETWORKS.testnet;
const PAYER = "0x900f36953fc102c5233dFF03DcB4bDA4D6b2D601";
const TO = "0x0326474Ab143A24fE658180e777385BCfCbFFeB2";
const transferLog = (from, to, value) => ({
  address: ARC_USDC,
  topics: encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } }),
  data: encodeAbiParameters([{ type: "uint256" }], [value]),
});
const transferInput = (tagged) => encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [TO, 1_000_000n] }) + (tagged ? tagSuffix("0x7c11aa02").slice(2) : "");

describe("classifyPayment", () => {
  it("counts a tagged USDC transfer from a browser wallet", () => {
    const tx = { from: PAYER, to: ARC_USDC, input: transferInput(true) };
    const receipt = { status: "success", logs: [transferLog(PAYER, TO, 1_000_000n)] };
    expect(classifyPayment(net, tx, receipt)).toEqual({ via: "wallet", amount: 1_000_000n, to: TO });
  });
  it("counts a passkey payment: the tagged transfer sits inside a user operation", () => {
    const tx = { from: "0x4337000000000000000000000000000000000001", to: "0x0000000071727De22E5E9d8BAf0edAc6f37da032", input: "0x765e827f" + transferInput(true).slice(2) };
    const receipt = { status: "success", logs: [transferLog(PAYER, "0x00000000000000000000000000000000000000ee", 9_000n), transferLog(PAYER, TO, 1_000_000n)] };
    expect(classifyPayment(net, tx, receipt)).toEqual({ via: "passkey", amount: 1_000_000n, to: TO });
  });
  it("counts a Gateway mint by its AttestationUsed event", () => {
    const log = {
      address: net.gatewayMinter,
      topics: encodeEventTopics({ abi: gatewayMinterAbi, eventName: "AttestationUsed", args: { token: ARC_USDC, recipient: TO, transferSpecHash: pad("0x01") } }),
      data: encodeAbiParameters([{ type: "uint32" }, { type: "bytes32" }, { type: "bytes32" }, { type: "uint256" }], [6, pad(PAYER), pad(PAYER), 1_000_000n]),
    };
    const tx = { from: PAYER, to: net.gatewayMinter, input: "0x" };
    expect(classifyPayment(net, tx, { status: "success", logs: [log] })).toEqual({ via: "gateway", amount: 1_000_000n, to: TO });
  });
  it("ignores untagged transfers, failed transactions and anything else", () => {
    const logs = [transferLog(PAYER, TO, 1_000_000n)];
    expect(classifyPayment(net, { from: PAYER, to: ARC_USDC, input: transferInput(false) }, { status: "success", logs })).toBeNull();
    expect(classifyPayment(net, { from: PAYER, to: ARC_USDC, input: transferInput(true) }, { status: "reverted", logs })).toBeNull();
    expect(classifyPayment(net, { from: PAYER, to: ARC_USDC, input: transferInput(true) }, { status: "success", logs: [] })).toBeNull();
  });
});

describe("recordCommands", () => {
  it("adds the payment to the totals, the day and the recent list", () => {
    const cmds = recordCommands("testnet", { hash: "0xab", via: "gateway", source: "chirp", amount: 2_500_000n, to: TO, at: Date.UTC(2026, 11, 23, 10) });
    expect(cmds).toContainEqual(["HINCRBY", "ft:testnet:totals", "count", 1]);
    expect(cmds).toContainEqual(["HINCRBY", "ft:testnet:totals", "micro", "2500000"]);
    expect(cmds).toContainEqual(["HINCRBY", "ft:testnet:totals", "via:gateway", 1]);
    expect(cmds).toContainEqual(["HINCRBY", "ft:testnet:totals", "source:chirp", 1]);
    expect(cmds).toContainEqual(["HINCRBY", "ft:testnet:days", "2026-12-23", 1]);
    expect(cmds.find((c) => c[0] === "LPUSH")[2]).toContain('"hash":"0xab"');
    expect(cmds).toContainEqual(["LTRIM", "ft:testnet:recent", 0, 19]);
  });
});

describe("summarize", () => {
  it("turns Redis replies into page numbers with 14 days, oldest first", () => {
    const s = summarize(
      ["count", "3", "micro", "4500000", "via:gateway", "1", "via:wallet", "2", "source:chirp", "2", "source:link", "1"],
      ["2026-12-23", "2", "2026-12-20", "1", "2026-11-01", "5"],
      ['{"hash":"0xab","via":"gateway","source":"chirp","amount":"1000000","to":"0x1","at":1}'],
      "2026-12-23",
    );
    expect(s.count).toBe(3);
    expect(s.volume).toBe(4_500_000n);
    expect(s.via).toEqual({ gateway: 1, wallet: 2, passkey: 0 });
    expect(s.source).toEqual({ chirp: 2, qr: 0, link: 1, other: 0 });
    expect(s.days).toHaveLength(14);
    expect(s.days.at(-1)).toEqual({ day: "2026-12-23", count: 2 });
    expect(s.days.at(-4)).toEqual({ day: "2026-12-20", count: 1 });
    expect(s.recent[0]).toMatchObject({ hash: "0xab", amount: 1_000_000n });
  });
  it("is all zeros with nothing stored", () => {
    const s = summarize(null, null, null, "2026-12-23");
    expect(s.count).toBe(0);
    expect(s.volume).toBe(0n);
    expect(s.recent).toEqual([]);
  });
});

describe("liveLine", () => {
  const now = Date.UTC(2026, 11, 24, 12, 0);
  const sum = (count, volume, at) => ({ count, volume, recent: at ? [{ at }] : [] });
  it("says how many, how much and when the last one landed", async () => {
    const { liveLine } = await import("./stats");
    expect(liveLine(sum(1, 1_000_000n, now - 3 * 3600_000), now)).toEqual({ payments: "1 payment", paid: "$1.00 USDC paid", last: "last one 3 hours ago" });
    expect(liveLine(sum(12, 25_500_000n, now - 40_000), now)).toEqual({ payments: "12 payments", paid: "$25.50 USDC paid", last: "last one just now" });
    expect(liveLine(sum(2, 2_000_000n, now - 5 * 60_000), now).last).toBe("last one 5 minutes ago");
    expect(liveLine(sum(2, 2_000_000n, now - 26 * 3600_000), now).last).toBe("last one 1 day ago");
  });
  it("stays hidden until there is a payment to show", async () => {
    const { liveLine } = await import("./stats");
    expect(liveLine(sum(0, 0n), now)).toBeNull();
    expect(liveLine(null, now)).toBeNull();
  });
});
