import { describe, expect, it } from "vitest";
import { BRIDGE_ROUTES, bridgeAmount, bridgeStepsReducer, initialBridgeSteps } from "./bridge";

describe("BRIDGE_ROUTES", () => {
  it("testnet bridges into Arc_Testnet from Ethereum Sepolia first; mainnet into Arc from Ethereum first", () => {
    expect(BRIDGE_ROUTES.testnet.to).toBe("Arc_Testnet");
    expect(BRIDGE_ROUTES.testnet.from[0]).toEqual({ id: "Ethereum_Sepolia", name: "Ethereum Sepolia", chainId: 11155111 });
    expect(BRIDGE_ROUTES.mainnet.to).toBe("Arc");
    expect(BRIDGE_ROUTES.mainnet.from[0]).toEqual({ id: "Ethereum", name: "Ethereum", chainId: 1 });
  });
});

describe("bridgeAmount", () => {
  it("turns base units into the decimal string Bridge Kit wants", () => {
    expect(bridgeAmount(1_000000n)).toBe("1");
    expect(bridgeAmount(2_500000n)).toBe("2.5");
    expect(bridgeAmount(1n)).toBe("0.000001");
  });
});

describe("bridgeStepsReducer", () => {
  const names = (s) => s.map((x) => `${x.key}:${x.state}`).join(" ");

  it("starts with approve active and the rest todo", () => {
    expect(names(bridgeStepsReducer(initialBridgeSteps, { type: "START" }))).toBe(
      "approve:active burn:todo fetchAttestation:todo mint:todo",
    );
  });

  it("a successful step marks it done and activates the next", () => {
    let s = bridgeStepsReducer(initialBridgeSteps, { type: "START" });
    s = bridgeStepsReducer(s, { type: "STEP", method: "approve", values: { state: "success", txHash: "0x1" } });
    s = bridgeStepsReducer(s, { type: "STEP", method: "burn", values: { state: "success", txHash: "0x2" } });
    expect(names(s)).toBe("approve:done burn:done fetchAttestation:active mint:todo");
    expect(s[1].txHash).toBe("0x2");
  });

  it("noop (e.g. allowance already set) counts as done", () => {
    let s = bridgeStepsReducer(initialBridgeSteps, { type: "START" });
    s = bridgeStepsReducer(s, { type: "STEP", method: "approve", values: { state: "noop" } });
    expect(names(s)).toBe("approve:done burn:active fetchAttestation:todo mint:todo");
  });

  it("an error step stops there; FAIL marks the active step as error", () => {
    let s = bridgeStepsReducer(initialBridgeSteps, { type: "START" });
    s = bridgeStepsReducer(s, { type: "STEP", method: "approve", values: { state: "error", errorMessage: "rejected" } });
    expect(names(s)).toBe("approve:error burn:todo fetchAttestation:todo mint:todo");
    let t = bridgeStepsReducer(initialBridgeSteps, { type: "START" });
    t = bridgeStepsReducer(t, { type: "FAIL" });
    expect(t[0].state).toBe("error");
  });

  it("reAttest maps onto the attestation step; unknown methods are ignored", () => {
    let s = bridgeStepsReducer(initialBridgeSteps, { type: "START" });
    s = bridgeStepsReducer(s, { type: "STEP", method: "reAttest", values: { state: "success" } });
    expect(s[2].state).toBe("done");
    expect(bridgeStepsReducer(s, { type: "STEP", method: "wat", values: { state: "success" } })).toBe(s);
  });
});

describe("bridgeStepsReducer RESET", () => {
  it("RESET goes back to the initial steps", () => {
    const s = bridgeStepsReducer(initialBridgeSteps, { type: "START" });
    expect(bridgeStepsReducer(s, { type: "RESET" })).toBe(initialBridgeSteps);
  });
});

describe("bridgeAmountError", () => {
  it("needs at least 0.10 USDC so Circle's relay fee (~0.02) leaves something to receive", async () => {
    const { bridgeAmountError, MIN_BRIDGE } = await import("./bridge");
    expect(MIN_BRIDGE).toBe(100000n);
    expect(bridgeAmountError(99999n)).toBe("Bridge at least 0.10 USDC (Circle's relay fee is a few cents)");
    expect(bridgeAmountError(100000n)).toBeNull();
  });
});
