import { describe, expect, it } from "vitest";
import { THEME_SCRIPT, TOKENS, contrast, nextTheme, resolveTheme } from "./theme";

describe("resolveTheme", () => {
  it("uses the stored choice, else light", () => {
    expect(resolveTheme("dark")).toBe("dark");
    expect(resolveTheme("light")).toBe("light");
    expect(resolveTheme(null)).toBe("light");
    expect(resolveTheme("garbage")).toBe("light");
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
      expect(contrast(t["brand-fg"], t.brand)).toBeGreaterThanOrEqual(7); // lime buttons and highlight
      expect(contrast(t["night-fg"], t.night)).toBeGreaterThanOrEqual(7);
      expect(contrast(t["night-muted"], t.night)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("uses the cream page in light and one lime in both themes", () => {
    expect(TOKENS.light.ink).toBe("#FDFCF9");
    expect(TOKENS.dark.brand).toBe("#C6F432");
    expect(TOKENS.light.brand).toBe("#C6F432");
  });
  it("contrast of black on white is 21", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
  });
});

describe("THEME_SCRIPT", () => {
  it("reads the stored key before paint and ignores the system setting", () => {
    expect(THEME_SCRIPT).toContain("flashtap:theme");
    expect(THEME_SCRIPT).not.toContain("prefers-color-scheme");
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
  it("exposes every token as a Tailwind colour", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    for (const n of Object.keys(TOKENS.light)) expect(css).toContain(`--color-${n}: var(--${n});`);
  });
  it("NightSection sets the dark theme values", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const start = css.indexOf(".ft-night {");
    const vars = [...css.slice(start, css.indexOf("}", start)).matchAll(/--([\w-]+): ([^;]+);/g)];
    const themed = Object.keys(TOKENS.dark).filter((n) => TOKENS.dark[n] !== TOKENS.light[n]);
    expect(vars.map(([, name]) => name).sort()).toEqual(themed.sort());
    for (const [, name, value] of vars) {
      const ref = value.match(/^var\(--([\w-]+)\)$/);
      expect([name, ref ? TOKENS.dark[ref[1]] : value]).toEqual([name, TOKENS.dark[name]]);
    }
  });
});
