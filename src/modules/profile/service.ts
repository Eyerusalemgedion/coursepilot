import "server-only";
import { db } from "@/server/db";
import type { ThemePreference } from "@/generated/prisma/client";
import type { UpdateProfileInput } from "./schema";

// Services receive the user's ID from the session (never from the client) and
// only ever touch that user's rows.

export async function getProfile(userId: string) {
  // upsert covers users created before the Profile hook existed.
  return db.profile.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  return db.profile.upsert({
    where: { userId },
    update: input,
    create: { userId, ...input },
  });
}

export async function updateTheme(userId: string, theme: ThemePreference) {
  return db.profile.upsert({
    where: { userId },
    update: { theme },
    create: { userId, theme },
  });
}
