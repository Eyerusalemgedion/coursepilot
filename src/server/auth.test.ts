import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auth } from "./auth";
import { db } from "./db";
import { resetDatabase } from "../../tests/db-helpers";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("Better Auth integration", () => {
  it("signs up a user, hashes the password and creates a profile", async () => {
    const result = await auth.api.signUpEmail({
      body: { name: "Reem", email: "reem@example.com", password: "correct-horse-1" },
    });
    expect(result.user.email).toBe("reem@example.com");

    const account = await db.account.findFirstOrThrow({ where: { userId: result.user.id } });
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain("correct-horse-1");

    const profile = await db.profile.findUnique({ where: { userId: result.user.id } });
    expect(profile).not.toBeNull();
  });

  it("refuses a second account with the same email", async () => {
    const body = { name: "Reem", email: "dupe@example.com", password: "correct-horse-1" };
    await auth.api.signUpEmail({ body });
    await expect(auth.api.signUpEmail({ body })).rejects.toThrow();
    expect(await db.user.count({ where: { email: "dupe@example.com" } })).toBe(1);
  });

  it("signs in with the right password and rejects a wrong one", async () => {
    const body = { name: "Reem", email: "login@example.com", password: "correct-horse-1" };
    await auth.api.signUpEmail({ body });

    const ok = await auth.api.signInEmail({ body: { email: body.email, password: body.password } });
    expect(ok.user.email).toBe(body.email);

    await expect(
      auth.api.signInEmail({ body: { email: body.email, password: "wrong-password" } }),
    ).rejects.toThrow();
  });
});
