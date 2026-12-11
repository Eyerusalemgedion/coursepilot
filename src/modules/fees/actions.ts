"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { FEE_FIELDS, FeeSchema, PAYMENT_FIELDS, PaymentSchema } from "./schema";
import { addPayment, addReceipt, createFee, deleteFee, deletePayment, deleteReceipt, MAX_RECEIPTS_PER_PAYMENT, updateFee } from "./service";

export type FeeFormState = FormState;

const REASONS = {
  "not-found": "That fee was not found.",
  "term-not-found": "That term was not found. Please choose another.",
} as const;

export async function saveFeeAction(_prev: FeeFormState, formData: FormData): Promise<FeeFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const values = formValues(formData, FEE_FIELDS);
  const parsed = FeeSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  let feeId = id;
  try {
    const result = id ? await updateFee(user.id, id, parsed.data) : await createFee(user.id, parsed.data);
    if (!result.ok) return { ...fail(REASONS[result.reason]), values };
    feeId = result.id;
  } catch (error) {
    console.error("saveFee failed", error);
    return { ...fail("Could not save the fee. Please try again."), values };
  }
  revalidatePath("/", "layout");
  redirect(`/fees/${feeId}`);
}

export async function deleteFeeAction(formData: FormData) {
  const user = await requireUser();
  await deleteFee(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect("/fees");
}

export async function addPaymentAction(_prev: FeeFormState, formData: FormData): Promise<FeeFormState> {
  const user = await requireUser();
  const values = formValues(formData, PAYMENT_FIELDS);
  const parsed = PaymentSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  try {
    const result = await addPayment(user.id, parsed.data);
    if (!result.ok) return { ...fail(REASONS[result.reason]), values };
  } catch (error) {
    console.error("addPayment failed", error);
    return { ...fail("Could not save the payment. Please try again."), values };
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function deletePaymentAction(formData: FormData) {
  const user = await requireUser();
  const feeId = formText(formData, "feeItemId");
  await deletePayment(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(/^[A-Za-z0-9]{1,64}$/.test(feeId) ? `/fees/${feeId}` : "/fees");
}

const RECEIPT_PROBLEMS = {
  "not-found": "That payment was not found.",
  "too-many": `A payment can have up to ${MAX_RECEIPTS_PER_PAYMENT} receipts. Remove one first.`,
  missing: "Choose a file first.",
  "too-large": "That file is larger than 5 MB. Try a smaller photo or a PDF export.",
  "wrong-type": "Use a PDF, PNG, JPEG or WebP file.",
  unreadable: "That image could not be read. Try saving it again or taking a new photo.",
} as const;

export async function addReceiptAction(_prev: FeeFormState, formData: FormData): Promise<FeeFormState> {
  const user = await requireUser();
  const paymentId = formText(formData, "paymentId");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail(RECEIPT_PROBLEMS.missing, { file: [RECEIPT_PROBLEMS.missing] });
  try {
    const result = await addReceipt(user.id, paymentId, { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name });
    if (!result.ok) return fail(RECEIPT_PROBLEMS[result.reason], { file: [RECEIPT_PROBLEMS[result.reason]] });
  } catch (error) {
    console.error("addReceipt failed", error);
    return fail("Could not save the receipt. Please try again.");
  }
  revalidatePath("/fees", "layout");
  return { ok: true, data: undefined };
}

export async function deleteReceiptAction(formData: FormData) {
  const user = await requireUser();
  const feeId = formText(formData, "feeItemId");
  await deleteReceipt(user.id, formText(formData, "id"));
  revalidatePath("/fees", "layout");
  redirect(/^[A-Za-z0-9]{1,64}$/.test(feeId) ? `/fees/${feeId}` : "/fees");
}
