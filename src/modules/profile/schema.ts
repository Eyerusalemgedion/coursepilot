import * as z from "zod";

export const THEMES = ["SYSTEM", "LIGHT", "DARK"] as const;
export const EDUCATION_LEVELS = [
  "SECONDARY",
  "UNDERGRADUATE",
  "POSTGRADUATE",
  "SELF_LEARNER",
  "OTHER",
] as const;
export const AI_AUTONOMY_LEVELS = ["SUGGEST_ONLY", "ASK_EACH_TIME", "AUTO_LOW_RISK"] as const;

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const UpdateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(100, { error: "Display name must be 100 characters or fewer." })
    .transform((v) => (v === "" ? null : v)),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimeZone, { error: "Please choose a valid time zone." }),
  educationLevel: z
    .union([z.enum(EDUCATION_LEVELS), z.literal("")])
    .transform((v) => (v === "" ? null : v)),
  bio: z
    .string()
    .trim()
    .max(500, { error: "Bio must be 500 characters or fewer." })
    .transform((v) => (v === "" ? null : v)),
  theme: z.enum(THEMES, { error: "Please choose a theme." }),
  aiAutonomy: z.enum(AI_AUTONOMY_LEVELS, { error: "Please choose an AI autonomy level." }),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

/** The quick theme toggle sends lower-case values; the profile stores upper case. */
export const SetThemeSchema = z
  .enum(["light", "dark", "system"], { error: "Please choose a theme." })
  .transform((v) => v.toUpperCase() as (typeof THEMES)[number]);
