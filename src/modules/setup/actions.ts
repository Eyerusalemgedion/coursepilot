"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/session";
import { hideSetupCard } from "./service";

export async function hideSetupCardAction() {
  const user = await requireUser();
  await hideSetupCard(user.id);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

