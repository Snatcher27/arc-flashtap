import { afterEach, describe, expect, it, vi } from "vitest";
import { IDLE, getPending, setPending, subscribePending } from "./escrowPending";

afterEach(() => setPending(IDLE));

describe("escrow pending store", () => {
  it("starts idle", () => {
    expect(getPending()).toEqual({ busy: false, error: null, progress: null });
    expect(IDLE).toEqual(getPending());
  });
  it("merges updates into a new snapshot and tells subscribers", () => {
    const seen = vi.fn();
    const stop = subscribePending(seen);
    const before = getPending();
    setPending({ busy: true, progress: { step: 0, total: 2 } });
    expect(getPending()).toEqual({ busy: true, error: null, progress: { step: 0, total: 2 } });
    expect(getPending()).not.toBe(before);
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
    setPending({ busy: false, error: "Sent, but couldn't confirm it." });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(getPending()).toEqual({ busy: false, error: "Sent, but couldn't confirm it.", progress: { step: 0, total: 2 } });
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
