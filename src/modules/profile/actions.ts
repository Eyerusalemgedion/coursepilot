"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { requireUser } from "@/server/session";
import { fail, type ActionResult } from "@/lib/action-result";
import { SetThemeSchema, UpdateProfileSchema } from "./schema";
import { updateProfile, updateTheme } from "./service";

export type ProfileFormState = ActionResult | undefined;

export async function updateProfileAction(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser();

  const parsed = UpdateProfileSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    timezone: formData.get("timezone"),
    educationLevel: formData.get("educationLevel") ?? "",
    bio: formData.get("bio") ?? "",
    theme: formData.get("theme"),
    aiAutonomy: formData.get("aiAutonomy"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  }

  try {
    await updateProfile(user.id, parsed.data);
  } catch (error) {
    console.error("updateProfile failed", error);
    return fail("Could not save your profile. Please try again.");
  }

  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

// Quick theme toggle in the app shell. The browser has already switched the
// theme and saved it in a cookie; this stores it in the profile so it follows
// the user to other devices. No revalidatePath: nothing on screen depends on
// it, and re-rendering the layout would only repeat what the browser did.
export async function setThemeAction(theme: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = SetThemeSchema.safeParse(theme);
  if (!parsed.success) return fail("Please choose a theme.");
  try {
    await updateTheme(user.id, parsed.data);
  } catch (error) {
    console.error("updateTheme failed", error);
    return fail("Could not save your theme. It still applies on this device.");
  }
  return { ok: true, data: undefined };
}
