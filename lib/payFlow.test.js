import { describe, expect, it } from "vitest";
import { initialPay, isUserRejection, payReducer } from "./payFlow";

const req = (id = "0x0a1b2c3d", network = "testnet") => ({
  network,
  to: "0x52908400098527886E0F7030069857D2E4169EE7",
  amount: 5_000000n,
  id,
  note: "Chai",
});
const run = (events, start = initialPay) => events.reduce(payReducer, start);

describe("payReducer", () => {
  it("walks the happy Gateway path through every state", () => {
    const seen = [];
    let s = initialPay;
    for (const e of [
      { type: "LISTEN" },
      { type: "HEARD", req: req() },
      { type: "PICK", id: "0x0a1b2c3d" },
      { type: "CONFIRM", network: "testnet", path: "gateway" },
      { type: "SWITCHED" },
      { type: "SIGNED" },
      { type: "ATTESTED" },
      { type: "MINTED", txHash: "0xabc", settledMs: 900 },
    ]) {
      s = payReducer(s, e);
      seen.push(s.step);
    }
    expect(seen).toEqual(["listening", "choosing", "confirm", "switching", "signing", "attesting", "minting", "done"]);
    expect(s.txHash).toBe("0xabc");
    expect(s.settledMs).toBe(900);
    expect(s.error).toBeNull();
  });

  it("direct path goes switching → minting → done", () => {
    const s = run([
      { type: "OPEN", req: req() },
      { type: "CONFIRM", network: "testnet", path: "direct" },
      { type: "SWITCHED" },
    ]);
    expect(s.step).toBe("minting");
    expect(payReducer(s, { type: "MINTED", txHash: "0x1", settledMs: 1 }).step).toBe("done");
  });

  it("refuses a request for the other network and stays on confirm", () => {
    const s = run([
      { type: "OPEN", req: req("0x0a1b2c3d", "mainnet") },
      { type: "CONFIRM", network: "testnet", path: "gateway" },
    ]);
    expect(s.step).toBe("confirm");
    expect(s.error).toBe("This request is for Mainnet. Switch network to pay it.");
  });

  it("REJECTED during signing returns to confirm with Signature cancelled", () => {
    const s = run([
      { type: "OPEN", req: req() },
      { type: "CONFIRM", network: "testnet", path: "gateway" },
      { type: "SWITCHED" },
      { type: "REJECTED" },
    ]);
    expect(s.step).toBe("confirm");
    expect(s.error).toBe("Signature cancelled");
  });

  it("FAILED during attesting returns to confirm with the message", () => {
    const s = run([
      { type: "OPEN", req: req() },
      { type: "CONFIRM", network: "testnet", path: "gateway" },
      { type: "SWITCHED" },
      { type: "SIGNED" },
      { type: "FAILED", message: "Gateway attestation timed out" },
    ]);
    expect(s.step).toBe("confirm");
    expect(s.error).toBe("Gateway attestation timed out");
  });

  it("GAS_LOW keeps confirm with the gas message", () => {
    const s = run([
      { type: "OPEN", req: req() },
      { type: "CONFIRM", network: "testnet", path: "gateway" },
      { type: "GAS_LOW" },
    ]);
    expect(s.step).toBe("confirm");
    expect(s.error).toBe("Need ~0.01 USDC on Arc for gas");
  });

  it("hearing the same chirp twice keeps one entry; a new chirp adds one", () => {
    const s = run([{ type: "LISTEN" }, { type: "HEARD", req: req() }, { type: "HEARD", req: req() }]);
    expect(s.heard).toHaveLength(1);
    expect(run([{ type: "HEARD", req: req("0x11111111") }], s).heard).toHaveLength(2);
  });

  it("CONFIRM clears an earlier error; RESET goes back to idle", () => {
    let s = run([{ type: "OPEN", req: req() }, { type: "CONFIRM", network: "testnet", path: "gateway" }, { type: "GAS_LOW" }]);
    s = payReducer(s, { type: "CONFIRM", network: "testnet", path: "gateway" });
    expect(s.error).toBeNull();
    expect(payReducer(s, { type: "RESET" })).toEqual(initialPay);
  });

  it("ignores busy events that arrive in the wrong state", () => {
    expect(payReducer(initialPay, { type: "SIGNED" })).toBe(initialPay);
    expect(payReducer(initialPay, { type: "REJECTED" })).toBe(initialPay);
  });
});

describe("isUserRejection", () => {
  it("treats a cancelled passkey prompt as a rejection", () => {
    expect(isUserRejection(Object.assign(new Error("x"), { name: "NotAllowedError" }))).toBe(true);
  });
  it("spots wallet rejections by code, name or message", () => {
    expect(isUserRejection({ code: 4001 })).toBe(true);
    expect(isUserRejection({ name: "UserRejectedRequestError" })).toBe(true);
    expect(isUserRejection({ cause: { code: 4001 } })).toBe(true);
    expect(isUserRejection(new Error("User denied transaction signature"))).toBe(true);
    expect(isUserRejection(new Error("execution reverted"))).toBe(false);
  });
});

describe("passkey cancel wording", () => {
  it("REJECTED from a passkey prompt says Passkey cancelled", () => {
    let s = payReducer(initialPay, { type: "OPEN", req: { network: "testnet", id: "0x01" } });
    s = payReducer(s, { type: "CONFIRM", network: "testnet", path: "direct" });
    s = payReducer(s, { type: "SWITCHED" });
    s = payReducer(s, { type: "REJECTED", passkey: true });
    expect(s.step).toBe("confirm");
    expect(s.error).toBe("Passkey cancelled");
  });
});

describe("where the request came from", () => {
  it("remembers a link or QR source on OPEN", () => {
    expect(payReducer(initialPay, { type: "OPEN", req: req(), source: "link" }).source).toBe("link");
    expect(payReducer(initialPay, { type: "OPEN", req: req(), source: "qr" }).source).toBe("qr");
  });
  it("marks a request picked from the heard list as chirp", () => {
    const heard = payReducer({ ...initialPay, step: "listening" }, { type: "HEARD", req: req() });
    expect(payReducer(heard, { type: "PICK", id: req().id }).source).toBe("chirp");
  });
  it("forgets the source on RESET", () => {
    const s = payReducer(initialPay, { type: "OPEN", req: req(), source: "link" });
    expect(payReducer(s, { type: "RESET" }).source).toBeNull();
  });
});
