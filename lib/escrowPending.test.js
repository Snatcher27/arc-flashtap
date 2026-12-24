import { afterEach, describe, expect, it, vi } from "vitest";
import { IDLE, getPending, pendingFor, setPending, subscribePending } from "./escrowPending";

afterEach(() => setPending(IDLE));

describe("escrow pending store", () => {
  it("starts idle", () => {
    expect(getPending()).toEqual({ busy: false, error: null, progress: null, done: null, owner: null });
    expect(IDLE).toEqual(getPending());
  });
  it("merges updates into a new snapshot and tells subscribers", () => {
    const seen = vi.fn();
    const stop = subscribePending(seen);
    const before = getPending();
    setPending({ busy: true, progress: { step: 0, total: 2 } });
    expect(getPending()).toEqual({ ...IDLE, busy: true, progress: { step: 0, total: 2 } });
    expect(getPending()).not.toBe(before);
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
    setPending({ busy: false, error: "Sent, but couldn't confirm it." });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(getPending()).toEqual({ ...IDLE, error: "Sent, but couldn't confirm it.", progress: { step: 0, total: 2 } });
  });
  it("keeps the same snapshot when nothing changes", () => {
    const seen = vi.fn();
    const stop = subscribePending(seen);
    const before = getPending();
    setPending({ error: null });
    expect(getPending()).toBe(before);
    expect(seen).not.toHaveBeenCalled();
    stop();
  });
});

describe("pendingFor", () => {
  const ME = "0x9336e3F0B913C4316Fc75918fDb88aA5e1fe49Dc";
  const done = { net: "testnet", id: 12, url: "/escrow?net=testnet&id=12" };
  it("shows the paying wallet its error and finished deal, in any letter case", () => {
    const s = { ...IDLE, error: "Nope", done, owner: ME };
    expect(pendingFor(s, ME.toLowerCase())).toEqual({ busy: false, progress: null, error: "Nope", done });
  });
  it("hides another wallet's error and finished deal, but never hides a payment in flight", () => {
    const s = { ...IDLE, busy: true, progress: { step: 1, total: 2 }, error: "Nope", done, owner: ME };
    expect(pendingFor(s, "0x1111111111111111111111111111111111111111")).toEqual({ busy: true, progress: { step: 1, total: 2 }, error: null, done: null });
    expect(pendingFor(s, undefined)).toEqual({ busy: true, progress: { step: 1, total: 2 }, error: null, done: null });
  });
});
