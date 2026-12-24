import { describe, it, expect } from "vitest";
import { nextCard, STACK_CARDS, FAQ_ITEMS } from "./landing";

describe("nextCard", () => {
  it("steps forward and wraps to the first card", () => {
    expect(nextCard(0, 4)).toBe(1);
    expect(nextCard(3, 4)).toBe(0);
  });
});

describe("STACK_CARDS", () => {
  it("has the four product cards in order", () => {
    expect(STACK_CARDS.map((c) => c.title)).toEqual(["Tap to pay", "Escrow", "Split", "Merchant"]);
  });
});

describe("FAQ_ITEMS", () => {
  it("has 5 or 6 questions, each with an answer", () => {
    expect(FAQ_ITEMS.length).toBeGreaterThanOrEqual(5);
    expect(FAQ_ITEMS.length).toBeLessThanOrEqual(6);
    for (const { q, a } of FAQ_ITEMS) {
      expect(q.trim()).not.toBe("");
      expect(a.trim()).not.toBe("");
    }
  });

  it("only uses numbers already on the landing page or in the README", () => {
    const allowed = ["0.7s", "3 days", "14 days", "50/50"];
    for (const { q, a } of FAQ_ITEMS) {
      const found = `${q} ${a}`.match(/\d+(?:[./]\d+)*(?:s\b| days?\b)?/g) ?? [];
      for (const n of found) expect(allowed, `"${n}" in: ${a}`).toContain(n);
    }
  });
});
