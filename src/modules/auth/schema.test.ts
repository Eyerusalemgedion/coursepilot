import { describe, expect, it } from "vitest";
import { SignInSchema, SignUpSchema } from "./schema";

describe("SignUpSchema", () => {
  it("normalizes email and trims name", () => {
    const result = SignUpSchema.parse({
      name: "  Reem ",
      email: " Reem@Example.COM ",
      password: "longenough",
    });
    expect(result).toEqual({ name: "Reem", email: "reem@example.com", password: "longenough" });
  });

  it("rejects short passwords", () => {
    const result = SignUpSchema.safeParse({ name: "A", email: "a@b.co", password: "short" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid emails and empty names", () => {
    expect(SignUpSchema.safeParse({ name: "", email: "a@b.co", password: "longenough" }).success).toBe(false);
    expect(SignUpSchema.safeParse({ name: "A", email: "nope", password: "longenough" }).success).toBe(false);
  });
});

describe("SignInSchema", () => {
  it("requires a password", () => {
    expect(SignInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});
