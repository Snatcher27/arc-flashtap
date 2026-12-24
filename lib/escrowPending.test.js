import { afterEach, describe, expect, it, vi } from "vitest";
import { IDLE, clearDoneFor, clearErrorFor, getPending, pendingFor, setErrorFor, setPending, subscribePending } from "./escrowPending";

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

describe("per-wallet clears", () => {
  const W = "0x9336e3F0B913C4316Fc75918fDb88aA5e1fe49Dc";
  const X = "0x1111111111111111111111111111111111111111";
  const done = { net: "testnet", id: 12, url: "/escrow?net=testnet&id=12" };
  it("another wallet's clear leaves the payer's deal and error alone", () => {
    setPending({ done, error: "Nope", owner: W });
    clearErrorFor(X);
    clearDoneFor(X);
    expect(getPending()).toEqual({ ...IDLE, done, error: "Nope", owner: W });
    expect(pendingFor(getPending(), X)).toEqual({ busy: false, progress: null, error: null, done: null });
    expect(pendingFor(getPending(), W.toLowerCase())).toEqual({ busy: false, progress: null, error: "Nope", done });
  });
  it("the payer's own clears touch only that field and never the owner", () => {
    setPending({ done, error: "Nope", owner: W });
    clearErrorFor(W.toLowerCase());
    expect(getPending()).toEqual({ ...IDLE, done, owner: W });
    clearDoneFor(W);
    expect(getPending()).toEqual({ ...IDLE, owner: W });
  });
  it("an error for another wallet replaces the store; for the owner it only sets the error", () => {
    setPending({ done, error: "Nope", owner: W });
    setErrorFor(W, "Again");
    expect(getPending()).toEqual({ ...IDLE, done, error: "Again", owner: W });
    setErrorFor(X, "Late");
    expect(getPending()).toEqual({ ...IDLE, error: "Late", owner: X });
  });
});
