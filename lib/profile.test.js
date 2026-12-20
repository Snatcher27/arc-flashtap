import { describe, expect, it } from "vitest";
import { cleanName, parseProfile, validPhoto } from "./profile";

const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

describe("cleanName", () => {
  it("trims, collapses spaces and strips control characters", () => {
    expect(cleanName("  Anuj \n\t  Studio\u0000 ")).toBe("Anuj Studio");
  });
  it("caps at 40 characters", () => {
    expect(cleanName("a".repeat(60))).toHaveLength(40);
  });
  it("keeps non-Latin names and treats junk as empty", () => {
    expect(cleanName("अनुज")).toBe("अनुज");
    expect(cleanName(null)).toBe("");
    expect(cleanName(42)).toBe("");
  });
});

describe("validPhoto", () => {
  it("accepts a small jpeg data URL", () => expect(validPhoto(JPG)).toBe(true));
  it("rejects other schemes, svg and oversized images", () => {
    expect(validPhoto("https://evil.example/x.jpg")).toBe(false);
    expect(validPhoto("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(validPhoto("data:image/jpeg;base64," + "A".repeat(60001))).toBe(false);
    expect(validPhoto(undefined)).toBe(false);
  });
});

describe("parseProfile", () => {
  it("reads a stored profile and cleans it", () => {
    expect(parseProfile(JSON.stringify({ name: " Anuj ", photo: JPG }))).toEqual({ name: "Anuj", photo: JPG });
  });
  it("drops a bad photo and survives bad JSON", () => {
    expect(parseProfile(JSON.stringify({ name: "A", photo: "javascript:alert(1)" }))).toEqual({ name: "A", photo: null });
    expect(parseProfile("{oops")).toEqual({ name: "", photo: null });
    expect(parseProfile(null)).toEqual({ name: "", photo: null });
  });
});
