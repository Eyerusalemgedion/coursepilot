import { db } from "@/server/db";

// Removes every row between tests. Deleting users cascades to their data.
export async function resetDatabase() {
  await db.verification.deleteMany();
  await db.user.deleteMany();
  // Shared directory rows (ADR-030); tests add the ones they need.
  await db.institutionDirectoryEntry.deleteMany();
}

export async function createTestUser(email: string) {
  return db.user.create({ data: { name: email.split("@")[0], email } });
}
