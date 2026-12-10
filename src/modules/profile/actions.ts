"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { requireUser } from "@/server/session";
import { fail, type ActionResult } from "@/lib/action-result";
import { UpdateProfileSchema } from "./schema";
import { updateProfile } from "./service";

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
