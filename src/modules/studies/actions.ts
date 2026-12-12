"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { safeSetupReturn } from "@/lib/setup";
import { requiredId } from "@/lib/zod-helpers";
import { queueInboxRecalculation } from "@/modules/inbox/recalculate";
import { requireUser } from "@/server/session";
import {
  ACADEMIC_YEAR_FIELDS,
  AcademicYearSchema,
  INSTITUTION_FIELDS,
  InstitutionSchema,
  PROGRAM_FIELDS,
  ProgramSchema,
} from "./schema";
import {
  addInstitutionFromDirectory,
  createAcademicYear,
  createInstitution,
  createProgram,
  deleteAcademicYear,
  deleteInstitution,
  deleteProgram,
  updateAcademicYear,
  updateInstitution,
  updateProgram,
  type WriteResult,
} from "./service";

export type StudiesFormState = FormState;

const STUDIES_PATH = "/academic/studies";

// One helper for the three save actions: validate, call the service, map
// "not found" to a message, then go back to the studies page.
async function save<S extends z.ZodType>(
  formData: FormData,
  fields: readonly string[],
  schema: S,
  write: (userId: string, id: string | null, data: z.infer<S>) => Promise<WriteResult>,
  messages: { notFound: string; parentNotFound: string },
): Promise<StudiesFormState> {
  const user = await requireUser();
  const id = formText(formData, "id") || null;
  const values = formValues(formData, fields);
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors as Record<string, string[]>), values };
  }
  try {
    const result = await write(user.id, id, parsed.data);
    if (!result.ok) return { ...fail(result.reason === "not-found" ? messages.notFound : messages.parentNotFound), values };
  } catch (error) {
    console.error("save studies record failed", error);
    return { ...fail("Could not save. Please try again."), values };
  }
  queueInboxRecalculation(user.id, "STUDIES_CHANGED");
  revalidatePath("/", "layout");
  redirect(safeSetupReturn(formText(formData, "returnTo")) ?? STUDIES_PATH);
}

export async function saveInstitutionAction(_prev: StudiesFormState, formData: FormData) {
  return save(formData, INSTITUTION_FIELDS, InstitutionSchema, (u, id, d) => (id ? updateInstitution(u, id, d) : createInstitution(u, d)), {
    notFound: "That institution was not found.",
    parentNotFound: "That institution was not found.",
  });
}

export async function saveProgramAction(_prev: StudiesFormState, formData: FormData) {
  return save(formData, PROGRAM_FIELDS, ProgramSchema, (u, id, d) => (id ? updateProgram(u, id, d) : createProgram(u, d)), {
    notFound: "That program was not found.",
    parentNotFound: "That institution was not found. Please choose another.",
  });
}

export async function saveAcademicYearAction(_prev: StudiesFormState, formData: FormData) {
  return save(formData, ACADEMIC_YEAR_FIELDS, AcademicYearSchema, (u, id, d) => (id ? updateAcademicYear(u, id, d) : createAcademicYear(u, d)), {
    notFound: "That academic year was not found.",
    parentNotFound: "That program was not found. Please choose another.",
  });
}

export async function deleteInstitutionAction(formData: FormData) {
  const user = await requireUser();
  await deleteInstitution(user.id, formText(formData, "id"));
  queueInboxRecalculation(user.id, "STUDIES_CHANGED");
  revalidatePath("/", "layout");
  redirect(STUDIES_PATH);
}

export async function deleteProgramAction(formData: FormData) {
  const user = await requireUser();
  await deleteProgram(user.id, formText(formData, "id"));
  queueInboxRecalculation(user.id, "STUDIES_CHANGED");
  revalidatePath("/", "layout");
  redirect(STUDIES_PATH);
}

export async function deleteAcademicYearAction(formData: FormData) {
  const user = await requireUser();
  await deleteAcademicYear(user.id, formText(formData, "id"));
  queueInboxRecalculation(user.id, "STUDIES_CHANGED");
  revalidatePath("/", "layout");
  redirect(STUDIES_PATH);
}

export async function addFromDirectoryAction(formData: FormData) {
  const user = await requireUser();
  const parsed = z.object({ entryId: requiredId }).safeParse({ entryId: formText(formData, "entryId") });
  const result = parsed.success ? await addInstitutionFromDirectory(user.id, parsed.data.entryId) : null;
  if (result?.ok) queueInboxRecalculation(user.id, "STUDIES_CHANGED");
  revalidatePath("/", "layout");
  redirect(safeSetupReturn(formText(formData, "returnTo")) ?? STUDIES_PATH);
}
