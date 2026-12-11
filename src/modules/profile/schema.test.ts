import { describe, expect, it } from "vitest";
import { SetThemeSchema, UpdateProfileSchema, isValidTimeZone } from "./schema";

const base = {
  displayName: "",
  timezone: "Africa/Addis_Ababa",
  educationLevel: "",
  bio: "",
  theme: "SYSTEM",
  aiAutonomy: "SUGGEST_ONLY",
};

describe("isValidTimeZone", () => {
  it("accepts IANA zones and rejects nonsense", () => {
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
});

describe("UpdateProfileSchema", () => {
  it("turns empty optional fields into null", () => {
    const result = UpdateProfileSchema.parse(base);
    expect(result.displayName).toBeNull();
    expect(result.educationLevel).toBeNull();
    expect(result.bio).toBeNull();
  });

  it("rejects an unknown theme and an invalid timezone", () => {
    expect(UpdateProfileSchema.safeParse({ ...base, theme: "NEON" }).success).toBe(false);
    expect(UpdateProfileSchema.safeParse({ ...base, timezone: "Nowhere" }).success).toBe(false);
  });

  it("rejects a display name over 100 characters", () => {
    expect(UpdateProfileSchema.safeParse({ ...base, displayName: "a".repeat(101) }).success).toBe(false);
  });
});

describe("SetThemeSchema", () => {
  it("maps toggle values to profile values and rejects anything else", () => {
    expect(SetThemeSchema.parse("dark")).toBe("DARK");
    expect(SetThemeSchema.parse("system")).toBe("SYSTEM");
    expect(SetThemeSchema.safeParse("DARK").success).toBe(false);
    expect(SetThemeSchema.safeParse(42).success).toBe(false);
  });
});
