"use server";

import { revalidatePath } from "next/cache";
import { fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/server/session";
import { UpdateCourseSchema } from "./schema";
import { disconnectClassroom, syncClassroom, updateClassroomCourse } from "./service";

export type SyncState = ActionResult<{ added: number; courses: number }> | undefined;

export async function syncClassroomAction(): Promise<SyncState> {
  const user = await requireUser();
  const result = await syncClassroom(user.id);
  revalidatePath("/", "layout");
  return result.ok ? result : fail(result.error);
}

export type CourseState = ActionResult | undefined;

export async function updateClassroomCourseAction(_prev: CourseState, formData: FormData): Promise<CourseState> {
  const user = await requireUser();
  const parsed = UpdateCourseSchema.safeParse({
    id: formData.get("id"),
    included: formData.get("included") === "on",
    courseId: String(formData.get("courseId") ?? ""),
  });
  if (!parsed.success) return fail("Something went wrong. Reload the page and try again.");
  if (!(await updateClassroomCourse(user.id, parsed.data))) return fail("That course could not be saved. Reload the page and try again.");
  revalidatePath("/settings");
  return { ok: true, data: undefined };
}

export async function disconnectClassroomAction() {
  const user = await requireUser();
  await disconnectClassroom(user.id);
  revalidatePath("/", "layout");
}
