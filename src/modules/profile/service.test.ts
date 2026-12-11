import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { getProfile, updateProfile, updateTheme } from "./service";

const input = {
  displayName: "Reem",
  timezone: "Africa/Addis_Ababa",
  educationLevel: "UNDERGRADUATE" as const,
  bio: null,
  theme: "DARK" as const,
  aiAutonomy: "ASK_EACH_TIME" as const,
};

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("profile service", () => {
  it("creates a default profile on first read", async () => {
    const user = await createTestUser("a@example.com");
    const profile = await getProfile(user.id);
    expect(profile.userId).toBe(user.id);
    expect(profile.timezone).toBe("UTC");
    expect(profile.aiAutonomy).toBe("SUGGEST_ONLY");
  });

  it("updates only the given user's profile (ownership boundary)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    await getProfile(bob.id);

    await updateProfile(alice.id, input);

    const aliceProfile = await getProfile(alice.id);
    const bobProfile = await getProfile(bob.id);
    expect(aliceProfile.displayName).toBe("Reem");
    expect(aliceProfile.theme).toBe("DARK");
    expect(bobProfile.displayName).toBeNull();
    expect(bobProfile.theme).toBe("SYSTEM");
  });

  it("quick theme toggle changes only the signed-in user's theme", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    await updateProfile(bob.id, { ...input, theme: "LIGHT" });

    await updateTheme(alice.id, "DARK");

    expect((await getProfile(alice.id)).theme).toBe("DARK");
    const bobProfile = await getProfile(bob.id);
    expect(bobProfile.theme).toBe("LIGHT");
    expect(bobProfile.displayName).toBe("Reem");
  });

  it("deletes the profile when the user is deleted", async () => {
    const user = await createTestUser("gone@example.com");
    await getProfile(user.id);
    await db.user.delete({ where: { id: user.id } });
    expect(await db.profile.count({ where: { userId: user.id } })).toBe(0);
  });
});
