import { describe, expect, it } from "vitest";
import { ensureChain } from "./ensureChain";

const run = async (actual, known) => {
  const switched = [];
  await ensureChain({ getChainId: async () => actual }, 5042002, known, async (p) => switched.push(p.chainId));
  return switched;
};

describe("ensureChain", () => {
  it("asks the wallet itself, so a wallet that moved without telling the app still gets switched", async () => {
    expect(await run(84532, 5042002)).toEqual([5042002]);
  });
  it("switches when the app already knows the wallet is elsewhere", async () => {
    expect(await run(84532, 84532)).toEqual([5042002]);
  });
  it("leaves a wallet that is on the right chain alone", async () => {
    expect(await run(5042002, 5042002)).toEqual([]);
  });
  it("falls back to the app's record when the wallet can't say", async () => {
    const switched = [];
    await ensureChain({ getChainId: async () => { throw new Error("nope"); } }, 5042002, 84532, async (p) => switched.push(p.chainId));
    expect(switched).toEqual([5042002]);
  });
});
