import { describe, it, expect } from "vitest";
import { parseUsdc, formatUsdc } from "./money";

const ok = (t) => parseUsdc(t).value;
const err = (t) => parseUsdc(t).error;

describe("parseUsdc", () => {
  it("parses exact base units", () => {
    expect(ok("5")).toBe(5000000n);
    expect(ok("5.")).toBe(5000000n);
    expect(ok(".5")).toBe(500000n);
    expect(ok(" 12.345678 ")).toBe(12345678n);
  });

  it("rejects bad input with a message instead of rounding", () => {
    expect(err("1,5")).toBeTruthy();
    expect(err("0.0000001")).toBe("max 6 decimals");
    expect(err("-1")).toBeTruthy();
    expect(err("")).toBeTruthy();
    expect(err(".")).toBeTruthy();
    expect(err("abc")).toBeTruthy();
    expect(err("0")).toBe("must be more than 0");
    expect(err("0.000000")).toBe("must be more than 0");
  });

  it("rejects amounts that do not fit the 8-byte wire field", () => {
    expect(err("99999999999999")).toBeTruthy();
  });
});

describe("formatUsdc", () => {
  it("shows at least 2 and up to 6 decimals", () => {
    expect(formatUsdc(5000000n)).toBe("5.00");
    expect(formatUsdc(1234567n)).toBe("1.234567");
    expect(formatUsdc(1500000n)).toBe("1.50");
    expect(formatUsdc(0n)).toBe("0.00");
    expect(formatUsdc(1234567890000n)).toBe("1,234,567.89");
  });
});
