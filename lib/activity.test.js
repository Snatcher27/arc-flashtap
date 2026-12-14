import { getAddress } from "viem";
import { describe, expect, it } from "vitest";
import { fromBlockscout, fromLogs, labelsKey, toActivity } from "./activity";

const ME = "0x52908400098527886E0F7030069857D2E4169EE7";
const SHOP = getAddress("0xde709f2102306220921060314715629080e2fb77");
const ZERO = "0x0000000000000000000000000000000000000000";
const GW = "0x0077777d7EBA4688BDeF3E311b846F25870A19B9";
const t = (hash, from, to, value, ts, logIndex = 0) => ({ hash, from, to, value, ts, logIndex });

describe("toActivity", () => {
  it("marks direction and counterparty, newest first", () => {
    const out = toActivity([t("0xa", SHOP, ME, 5n, 100), t("0xb", ME, SHOP, 2n, 200)], ME.toLowerCase(), {});
    expect(out.map((a) => [a.hash, a.dir, a.counterparty])).toEqual([["0xb", "out", SHOP], ["0xa", "in", SHOP]]);
  });

  it("a self-transfer appears once even if fetched twice", () => {
    const self = t("0xc", ME, ME, 1n, 300);
    expect(toActivity([self, { ...self }], ME, {})).toHaveLength(1);
  });

  it("unlabelled hash has label null; saved labels win; gateway mints and deposits are named", () => {
    const out = toActivity(
      [t("0xa", SHOP, ME, 5n, 1), t("0xd", ZERO, ME, 9n, 2), t("0xe", ME, GW, 3n, 3), t("0xf", SHOP, ME, 4n, 4)],
      ME,
      { "0xf": "Sound Pay" },
      { gatewayWallet: GW },
    );
    const byHash = Object.fromEntries(out.map((a) => [a.hash, a.label]));
    expect(byHash).toEqual({ "0xa": null, "0xd": "Gateway", "0xe": "Gateway deposit", "0xf": "Sound Pay" });
  });

  it("ignores rows that do not involve me", () => {
    expect(toActivity([t("0xa", SHOP, GW, 1n, 1)], ME, {})).toEqual([]);
  });
});

describe("sources", () => {
  it("maps Blockscout token-transfers, keeping only USDC", () => {
    const items = [
      { transaction_hash: "0xa", log_index: 3, timestamp: "2026-12-14T09:20:16.000000Z", from: { hash: SHOP }, to: { hash: ME }, total: { value: "5983600" }, token: { address_hash: "0x3600000000000000000000000000000000000000" } },
      { transaction_hash: "0xb", log_index: 1, timestamp: "2026-12-14T09:20:16.000000Z", from: { hash: SHOP }, to: { hash: ME }, total: { value: "1" }, token: { address_hash: "0x1111111111111111111111111111111111111111" } },
    ];
    expect(fromBlockscout(items)).toEqual([t("0xa", SHOP, ME, 5983600n, Date.parse("2026-12-14T09:20:16Z") / 1000, 3)]);
  });

  it("maps viem Transfer logs with block timestamps", () => {
    const logs = [{ transactionHash: "0xa", logIndex: 2, blockNumber: 7n, args: { from: SHOP, to: ME, value: 5n } }];
    expect(fromLogs(logs, { "7": 1700000000 })).toEqual([t("0xa", SHOP, ME, 5n, 1700000000, 2)]);
  });

  it("labels are stored per address, case-insensitive", () => {
    expect(labelsKey(ME)).toBe(labelsKey(ME.toLowerCase()));
    expect(labelsKey(ME)).toBe(`flashtap:labels:${ME.toLowerCase()}`);
  });
});
