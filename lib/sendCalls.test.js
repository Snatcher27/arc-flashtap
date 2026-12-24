import { describe, expect, it } from "vitest";
import { sendCalls } from "./sendCalls";

const calls = [{ to: "0x1", data: "0xaa" }, { to: "0x2", data: "0xbb", value: 1n }];

function fakes(statuses = []) {
  const log = [];
  let n = 0;
  return {
    log,
    writeOne: async (call) => (log.push(`write ${call.to}`), `0xh${++n}`),
    waitOne: async (hash) => (log.push(`wait ${hash}`), { status: statuses[n - 1] ?? "success", transactionHash: `${hash}r` }),
  };
}

describe("sendCalls", () => {
  it("passkey sends all calls in one request", async () => {
    const requests = [];
    const provider = { request: async (r) => (requests.push(r), "0xtx") };
    const { log, writeOne, waitOne } = fakes();
    const connector = { id: "circlePasskey", getProvider: async () => provider };
    expect(await sendCalls({ connector, calls, writeOne, waitOne })).toBe("0xtx");
    expect(requests).toEqual([{ method: "flashtap_sendCalls", params: [calls] }]);
    expect(log).toEqual([]);
  });

  it("browser wallet sends calls in order and waits for each", async () => {
    const { log, writeOne, waitOne } = fakes();
    expect(await sendCalls({ connector: { id: "injected" }, calls, writeOne, waitOne })).toBe("0xh2r");
    expect(log).toEqual(["write 0x1", "wait 0xh1", "write 0x2", "wait 0xh2"]);
  });

  it("stops at the first failed call and does not send the rest", async () => {
    const { log, writeOne, waitOne } = fakes(["reverted"]);
    await expect(sendCalls({ connector: { id: "injected" }, calls, writeOne, waitOne })).rejects.toThrow("Transaction reverted");
    expect(log).toEqual(["write 0x1", "wait 0xh1"]);
  });

  it("returns the mined hash, which differs from the sent one if the wallet sped it up", async () => {
    const writeOne = async () => "0xsent";
    const waitOne = async () => ({ status: "success", transactionHash: "0xreplaced" });
    expect(await sendCalls({ connector: { id: "injected" }, calls: [calls[0]], writeOne, waitOne })).toBe("0xreplaced");
  });

  it("refuses an empty list of calls", async () => {
    const { writeOne, waitOne } = fakes();
    await expect(sendCalls({ connector: { id: "injected" }, calls: [], writeOne, waitOne })).rejects.toThrow("No calls");
    await expect(sendCalls({ connector: { id: "circlePasskey", getProvider: async () => ({}) }, calls: [], writeOne, waitOne })).rejects.toThrow("No calls");
  });
});
