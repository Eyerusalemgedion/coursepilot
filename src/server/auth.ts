import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db";
import { env } from "./env";

// Better Auth configuration. See docs/ARCHITECTURE_DECISIONS.md (ADR-003).
// Users, sessions and password hashes are stored in our own Postgres.
export const auth = betterAuth({
  secret: env().BETTER_AUTH_SECRET,
  baseURL: env().BETTER_AUTH_URL,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  // Built-in protection against brute-force sign-in attempts.
  rateLimit: { enabled: env().NODE_ENV === "production" },
  databaseHooks: {
    user: {
      create: {
        // Every new user gets a Profile with default preferences.
        after: async (user) => {
          await db.profile.create({ data: { userId: user.id } });
        },
      },
    },
  },
  // Lets server actions set the session cookie (must be the last plugin).
  plugins: [nextCookies()],
});
