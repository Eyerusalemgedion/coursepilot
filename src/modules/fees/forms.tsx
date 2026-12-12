"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { addPaymentAction, addReceiptAction, saveFeeAction, type FeeFormState } from "./actions";
import { FEE_KIND_LABELS, FEE_KINDS, PAYMENT_KIND_LABELS, PAYMENT_KINDS } from "./schema";

export type FeeValues = { label: string; kind: string; amount: string; currency: string; termId: string; dueDate: string; note: string };

export function FeeForm({ id, initial, terms }: { id?: string; initial: FeeValues; terms: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FeeFormState, FormData>(saveFeeAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { ...initial, ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField label="Name" name="label" id="fee-label" defaultValue={v.label} maxLength={120} required errors={errors?.label} hint='For example "Tuition, Semester I".' />
        <SelectField label="Kind" name="kind" id="fee-kind" defaultValue={v.kind} options={FEE_KINDS.map((k) => [k, FEE_KIND_LABELS[k]] as const)} errors={errors?.kind} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Amount" name="amount" id="fee-amount" inputMode="decimal" defaultValue={v.amount} required errors={errors?.amount} hint="What you owe in total." />
        <TextField
          label="Currency"
          name="currency"
          id="fee-currency"
          defaultValue={v.currency}
          maxLength={3}
          autoCapitalize="characters"
          required
          errors={errors?.currency}
          hint="3 letters, for example ETB."
        />
        <TextField label="Due date" name="dueDate" id="fee-due" type="date" defaultValue={v.dueDate} errors={errors?.dueDate} hint="Optional." />
      </div>
      <SelectField
        label="Term"
        name="termId"
        id="fee-term"
        defaultValue={v.termId}
        options={[["", "No term"] as const, ...terms.map((t) => [t.id, t.name] as const)]}
        errors={errors?.termId}
        hint="Optional."
      />
      <TextAreaField label="Note" name="note" id="fee-note" defaultValue={v.note} maxLength={500} errors={errors?.note} hint="Optional." />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save fee" : "Add fee"}
        </button>
        {id && (
          <Link href={`/fees/${id}`} className={buttonStyles.secondary}>
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}

export function PaymentForm({ feeItemId, currency, today }: { feeItemId: string; currency: string; today: string }) {
  const [state, action, pending] = useActionState<FeeFormState, FormData>(addPaymentAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { kind: "PAYMENT", amount: "", paidOn: today, method: "", reference: "", note: "", ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="feeItemId" value={feeItemId} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Saved in your record.</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="What is it?" name="kind" id="payment-kind" defaultValue={v.kind} options={PAYMENT_KINDS.map((k) => [k, PAYMENT_KIND_LABELS[k]] as const)} errors={errors?.kind} />
        <TextField label={`Amount (${currency})`} name="amount" id="payment-amount" inputMode="decimal" defaultValue={v.amount} required errors={errors?.amount} />
        <TextField label="Date" name="paidOn" id="payment-date" type="date" defaultValue={v.paidOn} required errors={errors?.paidOn} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Paid by" name="method" id="payment-method" defaultValue={v.method} maxLength={60} errors={errors?.method} hint="Optional, for example bank transfer, Telebirr or cash." />
        <TextField label="Reference" name="reference" id="payment-reference" defaultValue={v.reference} maxLength={80} errors={errors?.reference} hint="Optional, the receipt or transaction number." />
      </div>
      <TextField label="Note" name="note" id="payment-note" defaultValue={v.note} maxLength={300} errors={errors?.note} hint="Optional." />
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Saving…" : "Save to my record"}
      </button>
    </form>
  );
}

// One small form per payment. The file is checked again on the server (type from
// its bytes, size, image re-encoded); `accept` only helps the file picker.
export function ReceiptForm({ paymentId, label }: { paymentId: string; label: string }) {
  const [state, action, pending] = useActionState<FeeFormState, FormData>(addReceiptAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form key={formKey(state)} action={action} className="space-y-2" noValidate>
      <input type="hidden" name="paymentId" value={paymentId} />
      {state && !state.ok && !errors?.file && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Receipt added.</FormAlert>}
      <TextField
        label={label}
        name="file"
        id={`receipt-file-${paymentId}`}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        required
        errors={errors?.file}
        hint="PDF, PNG, JPEG or WebP, up to 5 MB. Only you can open it."
      />
      <button type="submit" disabled={pending} className={buttonStyles.secondary}>
        {pending ? "Uploading…" : "Add receipt"}
      </button>
    </form>
  );
}
