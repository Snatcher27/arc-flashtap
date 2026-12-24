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
});
