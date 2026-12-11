import { db } from "@/server/db";

// Removes every row between tests. Deleting users cascades to their data.
export async function resetDatabase() {
  await db.verification.deleteMany();
  await db.user.deleteMany();
}

export async function createTestUser(email: string) {
  return db.user.create({ data: { name: email.split("@")[0], email } });
}
