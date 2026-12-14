import { describe, expect, it } from "vitest";
import { APP_HOME, isLanding, isTabActive } from "./routes";

describe("routes", () => {
  it("only / is the landing page", () => {
    expect(isLanding("/")).toBe(true);
    expect(isLanding("/app")).toBe(false);
    expect(isLanding("/pay")).toBe(false);
    expect(isLanding(null)).toBe(false);
  });

  it("Home tab is active only on exactly /app; others on their own path", () => {
    expect(APP_HOME).toBe("/app");
    expect(isTabActive("/app", "/app")).toBe(true);
    expect(isTabActive("/app", "/apple")).toBe(false);
    expect(isTabActive("/pay", "/pay")).toBe(true);
    expect(isTabActive("/pay", "/payroll")).toBe(false);
    expect(isTabActive("/pay", "/app")).toBe(false);
    expect(isTabActive("/funds", "/funds/bridge")).toBe(true);
  });
});
