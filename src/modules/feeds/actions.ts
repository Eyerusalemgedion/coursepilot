"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { requireUser } from "@/server/session";
import { AddFeedSchema } from "./schema";
import { addFeed, removeFeed, syncFeed } from "./service";

export type AddFeedState = FormState<{ label: string; added: number; upcoming: number }>;

export async function addFeedAction(_prev: AddFeedState, formData: FormData): Promise<AddFeedState> {
  const user = await requireUser();
  const raw = String(formData.get("url") ?? "");
  const parsed = AddFeedSchema.safeParse({ url: raw });
  // The link is a secret, but it's the student's own and they just typed it, so it is echoed back on errors.
  if (!parsed.success) return { ...fail("Check the link.", z.flattenError(parsed.error).fieldErrors), values: { url: raw } };
  const result = await addFeed(user.id, parsed.data.url);
  if (!result.ok) return { ...fail("Couldn't add this calendar.", { url: [result.error] }), values: { url: raw } };
  revalidatePath("/", "layout");
  return { ok: true, data: { label: result.data.label, added: result.data.added, upcoming: result.data.upcoming } };
}

export type SyncFeedState = FormState<{ added: number; upcoming: number }>;

export async function syncFeedAction(_prev: SyncFeedState, formData: FormData): Promise<SyncFeedState> {
  const user = await requireUser();
  const result = await syncFeed(user.id, String(formData.get("id") ?? ""));
  revalidatePath("/", "layout");
  return result.ok ? result : fail(result.error);
}

export async function removeFeedAction(formData: FormData) {
  const user = await requireUser();
  await removeFeed(user.id, String(formData.get("id") ?? ""));
  revalidatePath("/", "layout");
}
