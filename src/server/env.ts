import "server-only";
import * as z from "zod";

// All server-side configuration is read and checked here, once.
// If a required variable is missing the app fails fast with a clear message
// instead of breaking later in a confusing way.
const EnvSchema = z.object({
  DATABASE_URL: z.url({ error: "DATABASE_URL must be a valid connection URL" }),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, { error: "BETTER_AUTH_SECRET must be at least 32 characters" }),
  BETTER_AUTH_URL: z.url({ error: "BETTER_AUTH_URL must be a valid URL" }),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Telegram forwarding (Academic Inbox). All three or none: without them the
  // app works and Settings says Telegram isn't set up on this server.
  TELEGRAM_BOT_TOKEN: z
    .string()
    .regex(/^\d+:[A-Za-z0-9_-]{30,}$/, { error: "TELEGRAM_BOT_TOKEN must look like 123456:ABC... (from @BotFather)" })
    .optional(),
  TELEGRAM_BOT_USERNAME: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9_]{3,31}[Bb][Oo][Tt]$/, { error: "TELEGRAM_BOT_USERNAME must be the bot's username without @, ending in bot" })
    .optional(),
  TELEGRAM_WEBHOOK_SECRET: z
    .string()
    .regex(/^[A-Za-z0-9_-]{32,256}$/, { error: "TELEGRAM_WEBHOOK_SECRET must be 32-256 letters, digits, _ or -" })
    .optional(),
  // Key for encrypting stored links and tokens (ADR-023): 32 random bytes,
  // base64. Optional: without it a key is derived from BETTER_AUTH_SECRET.
  INTEGRATIONS_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, { error: "INTEGRATIONS_ENCRYPTION_KEY must be 32 bytes, base64 (openssl rand -base64 32)" })
    .optional(),
  // Only for development and end-to-end tests: let calendar links point at
  // localhost or private network addresses. Never set this on a public server.
  INTEGRATIONS_ALLOW_PRIVATE_URLS: z.enum(["true", "false"]).optional(),
  // Google Classroom (read-only). Both or none: from a Google Cloud OAuth
  // client, see docs/GOOGLE_CLASSROOM_SETUP.md.
  GOOGLE_CLIENT_ID: z
    .string()
    .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, { error: "GOOGLE_CLIENT_ID must end in .apps.googleusercontent.com" })
    .optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(10, { error: "GOOGLE_CLIENT_SECRET looks too short" }).optional(),
  // Private file storage (ADR-033). Only "local" exists so far: files go in a
  // folder on this server, outside public/. Default: .data/files in the project.
  FILE_STORAGE_DRIVER: z.enum(["local"]).default("local"),
  FILE_STORAGE_DIR: z.string().min(1).optional(),
  // Tests only: send Telegram file downloads to a fake server at this address.
  TELEGRAM_API_BASE_FOR_TESTS: z.url().optional(),
  // Tests only: send all Google requests to a fake server at this address.
  GOOGLE_API_BASE_FOR_TESTS: z.url().optional(),
  // AI (Phase 5, ADR-042). "none" (the default) means no AI anywhere.
  // "anthropic" sends requests to Claude and needs a key and a monthly budget.
  // "scripted" returns canned replies without any network, for development
  // and end-to-end tests; it is refused in production.
  AI_PROVIDER: z.enum(["none", "anthropic", "scripted"]).default("none"),
  ANTHROPIC_API_KEY: z
    .string()
    .regex(/^sk-ant-[A-Za-z0-9_-]{20,}$/, { error: "ANTHROPIC_API_KEY must look like sk-ant-... (from the Anthropic Console)" })
    .optional(),
  AI_MODEL: z
    .string()
    .regex(/^claude-[a-z0-9-]+$/, { error: "AI_MODEL must be a Claude model ID such as claude-sonnet-5-5" })
    .default("claude-sonnet-5-5"),
  // Requests one student may send per day (their own time zone).
  AI_DAILY_LIMIT: z.coerce.number().int().min(1).max(10_000).default(50),
  // Estimated spend for the whole app per calendar month (UTC), in US dollars.
  // Required with AI_PROVIDER=anthropic, so there is never an unlimited default.
  AI_MONTHLY_BUDGET_USD: z.coerce.number().positive().max(100_000).optional(),
  // Tests only: allow AI_PROVIDER=scripted in a production build, which the
  // end-to-end tests run. Never set this on a public server.
  AI_SCRIPTED_FOR_TESTS: z.enum(["true", "false"]).optional(),
}).superRefine((e, ctx) => {
  if (e.AI_PROVIDER === "anthropic") {
    if (!e.ANTHROPIC_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["ANTHROPIC_API_KEY"], message: "AI_PROVIDER=anthropic needs ANTHROPIC_API_KEY" });
    }
    if (e.AI_MONTHLY_BUDGET_USD === undefined) {
      ctx.addIssue({ code: "custom", path: ["AI_MONTHLY_BUDGET_USD"], message: "AI_PROVIDER=anthropic needs AI_MONTHLY_BUDGET_USD (a spending limit in US dollars, e.g. 5)" });
    }
  }
  if (e.AI_PROVIDER === "scripted" && e.NODE_ENV === "production" && e.AI_SCRIPTED_FOR_TESTS !== "true") {
    ctx.addIssue({ code: "custom", path: ["AI_PROVIDER"], message: "AI_PROVIDER=scripted is for development and tests only" });
  }
  const telegram = [e.TELEGRAM_BOT_TOKEN, e.TELEGRAM_BOT_USERNAME, e.TELEGRAM_WEBHOOK_SECRET];
  if (Boolean(e.GOOGLE_CLIENT_ID) !== Boolean(e.GOOGLE_CLIENT_SECRET)) {
    ctx.addIssue({ code: "custom", path: ["GOOGLE_CLIENT_ID"], message: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither" });
  }
  if (telegram.some(Boolean) && !telegram.every(Boolean)) {
    ctx.addIssue({
      code: "custom",
      path: ["TELEGRAM_BOT_TOKEN"],
      message: "Set all of TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME and TELEGRAM_WEBHOOK_SECRET, or none of them",
    });
  }
});

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${details}\nSee .env.example.`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Telegram settings when all are configured, otherwise null. */
export function telegramConfig() {
  const e = env();
  if (!e.TELEGRAM_BOT_TOKEN || !e.TELEGRAM_BOT_USERNAME || !e.TELEGRAM_WEBHOOK_SECRET) return null;
  return {
    token: e.TELEGRAM_BOT_TOKEN,
    username: e.TELEGRAM_BOT_USERNAME,
    webhookSecret: e.TELEGRAM_WEBHOOK_SECRET,
    apiBase: e.TELEGRAM_API_BASE_FOR_TESTS?.replace(/\/$/, "") ?? "https://api.telegram.org",
  };
}

/** Google OAuth client and endpoints when configured, otherwise null. */
export function googleConfig() {
  const e = env();
  if (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET) return null;
  const fake = e.GOOGLE_API_BASE_FOR_TESTS?.replace(/\/$/, "");
  return {
    clientId: e.GOOGLE_CLIENT_ID,
    clientSecret: e.GOOGLE_CLIENT_SECRET,
    redirectUri: new URL("/api/google/callback", e.BETTER_AUTH_URL).toString(),
    authorizeUrl: fake ? `${fake}/o/oauth2/v2/auth` : "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: fake ? `${fake}/token` : "https://oauth2.googleapis.com/token",
    revokeUrl: fake ? `${fake}/revoke` : "https://oauth2.googleapis.com/revoke",
    classroomUrl: fake ? `${fake}/v1` : "https://classroom.googleapis.com/v1",
  };
}

export type GoogleConfig = NonNullable<ReturnType<typeof googleConfig>>;

/** AI settings when a provider is configured, otherwise null (ADR-042). */
export function aiConfig() {
  const e = env();
  if (e.AI_PROVIDER === "none") return null;
  return {
    provider: e.AI_PROVIDER,
    apiKey: e.ANTHROPIC_API_KEY ?? null,
    model: e.AI_MODEL,
    dailyLimit: e.AI_DAILY_LIMIT,
    // Scripted replies cost nothing; give them a budget so the same checks run.
    monthlyBudgetMicros: Math.round((e.AI_MONTHLY_BUDGET_USD ?? 1) * 1_000_000),
  };
}

export type AIConfig = NonNullable<ReturnType<typeof aiConfig>>;

export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
