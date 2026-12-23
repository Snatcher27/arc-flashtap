import { describe, expect, it } from "vitest";
import { InvalidRequestRpcError, RpcRequestError } from "viem";
import { errorReason } from "./errorReason";

describe("errorReason", () => {
  it("digs the server's own message out from behind viem's generic one", () => {
    const e = new InvalidRequestRpcError(new RpcRequestError({ body: {}, url: "https://x", error: { code: -32600, message: "paymaster: calldata not allowed" } }));
    expect(e.shortMessage).toBe("JSON is not a valid request object.");
    expect(errorReason(e)).toBe("paymaster: calldata not allowed");
  });
  it("falls back to the short message, then the message", () => {
    expect(errorReason({ shortMessage: "Short", message: "Long" })).toBe("Short");
    expect(errorReason(new Error("Plain"))).toBe("Plain");
  });
  it("keeps it to one readable line", () => {
    expect(errorReason(new Error("a\n  b ".repeat(80))).length).toBeLessThanOrEqual(160);
    expect(errorReason(null)).toBe("Unknown error");
  });
});
