import { describe, expect, it } from "vitest";
import { THEME_SCRIPT, TOKENS, contrast, nextTheme, resolveTheme } from "./theme";

describe("resolveTheme", () => {
  it("uses the stored choice, else the system setting", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme("garbage", false)).toBe("light");
  });
  it("toggles", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
  });
});

describe("token contrast", () => {
  for (const theme of ["dark", "light"]) {
    it(`${theme}: text stays readable on cards`, () => {
      const t = TOKENS[theme];
      expect(contrast(t.fg, t.panel)).toBeGreaterThanOrEqual(7);
      expect(contrast(t.muted, t.panel)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.subtle, t.panel)).toBeGreaterThanOrEqual(3);
      expect(contrast(t["accent-fg"], t.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.warn, t.panel)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.danger, t.panel)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.danger, t.ink)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accent, t.panel)).toBeGreaterThanOrEqual(4.5); // links and accent text
      expect(contrast(t.success, t.panel)).toBeGreaterThanOrEqual(4.5); // "Paid", "Verified" text
    });
  }
  it("contrast of black on white is 21", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
  });
});

describe("THEME_SCRIPT", () => {
  it("reads the stored key and the system setting before paint", () => {
    expect(THEME_SCRIPT).toContain("flashtap:theme");
    expect(THEME_SCRIPT).toContain("prefers-color-scheme");
  });
});

import { readFileSync } from "node:fs";
describe("globals.css", () => {
  it("defines every token for both themes with the same values as TOKENS", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const dark = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
    const light = css.slice(css.indexOf('[data-theme="light"] {'), css.indexOf("}", css.indexOf('[data-theme="light"] {')));
    for (const [n, v] of Object.entries(TOKENS.dark)) expect(dark).toContain(`--${n}: ${v};`);
    for (const [n, v] of Object.entries(TOKENS.light)) expect(light).toContain(`--${n}: ${v};`);
  });
});
