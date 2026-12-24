import { BaseError, ContractFunctionRevertedError, encodeErrorResult } from "viem";
import { describe, expect, it } from "vitest";
import { escrowError } from "./escrowError";
import { escrowAbi } from "./escrowAbi";

const data = (errorName) => encodeErrorResult({ abi: escrowAbi, errorName });
// What viem throws from eth_call / estimateGas: the revert data sits down the cause chain.
const raw = (errorName) => new BaseError("Execution reverted for an unknown reason.", { cause: Object.assign(new Error("execution reverted"), { data: data(errorName) }) });
const decoded = (errorName) =>
  new BaseError("The contract function reverted.", { cause: new ContractFunctionRevertedError({ abi: escrowAbi, data: data(errorName), functionName: "fund" }) });

describe("escrowError", () => {
  it("explains a deadline revert for the action that hit it", () => {
    expect(escrowError(raw("TooLate"), "fund")).toMatch(/due date has passed/i);
    expect(escrowError(raw("TooLate"), "submit")).toMatch(/due date has passed/i);
    expect(escrowError(raw("TooLate"), "dispute")).toMatch(/review window/i);
    expect(escrowError(decoded("TooEarly"), "claim")).toMatch(/review window/i);
    expect(escrowError(decoded("TooEarly"), "refund")).toMatch(/due date/i);
    expect(escrowError(decoded("TooEarly"), "fallback")).toMatch(/14 days/);
  });

  it("explains the other contract errors", () => {
    expect(escrowError(raw("WrongStatus"), "release")).toMatch(/changed/i);
    expect(escrowError(raw("NotAllowed"), "release")).toMatch(/wallet/i);
    expect(escrowError(raw("InvalidParams"), "submit")).toMatch(/500 bytes/);
  });

  it("falls back to the wallet's own reason", () => {
    expect(escrowError(new Error("User rejected the request."), "fund")).toBe("User rejected the request.");
    expect(escrowError(Object.assign(new Error("x"), { data: "0xdeadbeef" }), "fund")).toBe("x");
  });

  it("words a passkey or mined revert for escrow, not as a payment", () => {
    expect(escrowError(new Error("Payment reverted"), "release")).toBe("The transaction failed on Arc. Nothing was moved.");
    expect(escrowError(new Error("Transaction reverted"), "fund")).toBe("The transaction failed on Arc. Nothing was moved.");
    expect(escrowError(new BaseError("wrapped", { cause: new Error("Payment reverted") }), "claim")).toBe("The transaction failed on Arc. Nothing was moved.");
  });

  it("words a passkey timeout for escrow", () => {
    expect(escrowError(new Error("Payment not confirmed after 2 minutes. Check Activity before paying again."), "fund")).toBe(
      "Not confirmed yet. Refresh the deal before trying again.",
    );
  });

  it("says no USDC was locked when creating a deal fails on chain", () => {
    const line = "The transaction failed on Arc. No USDC was locked.";
    expect(escrowError(new Error("Transaction reverted"), "create")).toBe(line);
    expect(escrowError(new BaseError("wrapped", { cause: new Error("Payment reverted") }), "create")).toBe(line);
  });

  it("never says nothing was locked when a create is only unconfirmed", () => {
    const line = "Not confirmed yet. Check your Escrow list before trying again.";
    const timeout = new Error("Payment not confirmed after 2 minutes. Check Activity before paying again.");
    expect(escrowError(timeout, "create")).toBe(line);
    expect(escrowError(new BaseError("wrapped", { cause: timeout }), "create")).toBe(line);
  });

  it("explains the rules when a new deal is refused", () => {
    const line = "That doesn't fit the rules: brief 1–280 bytes, due date within 364 days.";
    expect(escrowError(raw("TooLate"), "create")).toBe(line);
    expect(escrowError(raw("InvalidParams"), "create")).toBe(line);
  });

  it("prefers the contract's reason when the replay found one", () => {
    expect(escrowError(new BaseError("Payment reverted", { cause: raw("TooLate").cause }), "submit")).toMatch(/due date has passed/i);
  });
});
