"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { LinkTargetSchema, RESOURCE_FIELDS, ResourceFormSchema, type LinkTarget } from "./schema";
import { createResource, deleteResource, linkResource, unlinkResource, updateResource } from "./service";

export type LibraryFormState = FormState;

const TARGET_GONE = "One of the places you chose to link it to was not found. Please check the list and try again.";

// Only these pages may be returned to after saving; anything else goes to the entry itself.
const RETURN_TO = /^\/(learn|academic\/courses)\/[A-Za-z0-9]{1,64}$/;

export async function saveResourceAction(_prev: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const rawLinks = formData.getAll("link").filter((v): v is string => typeof v === "string");
  const values = { ...formValues(formData, RESOURCE_FIELDS), links: rawLinks.join(",") };
  const parsed = ResourceFormSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };

  const targets: LinkTarget[] = [];
  for (const raw of rawLinks) {
    const t = LinkTargetSchema.safeParse(raw);
    if (!t.success) return { ...fail(TARGET_GONE), values };
    targets.push(t.data);
  }

  let resourceId: string;
  try {
    // Links are chosen when adding; on the edit page they are managed on the entry's page.
    const result = id ? await updateResource(user.id, id, parsed.data) : await createResource(user.id, parsed.data, targets);
    if (!result.ok) return { ...fail(result.reason === "not-found" ? "That Library entry was not found." : TARGET_GONE), values };
    resourceId = result.id;
  } catch (error) {
    console.error("saveResource failed", error);
    return { ...fail("Could not save it to your Library. Please try again."), values };
  }
  revalidatePath("/", "layout");
  const returnTo = formText(formData, "returnTo");
  redirect(!id && RETURN_TO.test(returnTo) ? returnTo : `/library/${resourceId}`);
}

export async function deleteResourceAction(formData: FormData) {
  const user = await requireUser();
  await deleteResource(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect("/library");
}

export async function linkResourceAction(_prev: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const target = LinkTargetSchema.safeParse(formText(formData, "target"));
  if (!target.success) return fail("Choose where to link it.", { target: ["Choose where to link it."] });
  try {
    const result = await linkResource(user.id, formText(formData, "resourceId"), target.data);
    if (!result.ok) return fail(result.reason === "not-found" ? "That Library entry was not found." : TARGET_GONE);
  } catch (error) {
    console.error("linkResource failed", error);
    return fail("Could not link it. Please try again.");
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function unlinkResourceAction(formData: FormData) {
  const user = await requireUser();
  const resourceId = await unlinkResource(user.id, formText(formData, "linkId"));
  revalidatePath("/", "layout");
  redirect(resourceId ? `/library/${resourceId}` : "/library");
}
