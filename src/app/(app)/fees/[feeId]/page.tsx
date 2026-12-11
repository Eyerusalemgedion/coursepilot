import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly, toDateOnlyValue, todayDateOnly } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/fees";
import { deleteFeeAction, deletePaymentAction } from "@/modules/fees/actions";
import { PaymentForm } from "@/modules/fees/forms";
import { FeeStatusBadge } from "@/modules/fees/parts";
import { FEE_KIND_LABELS, PAYMENT_KIND_LABELS } from "@/modules/fees/schema";
import { getFee } from "@/modules/fees/service";
import { getProfile } from "@/modules/profile/service";
import { ReminderPanel } from "@/modules/reminders/reminder-panel";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/fees/[feeId]">): Promise<Metadata> {
  const user = await requireUser();
  const fee = await getFee(user.id, (await params).feeId);
  return { title: fee ? fee.label : "Not found" };
}

export default async function FeePage({ params }: PageProps<"/fees/[feeId]">) {
  const user = await requireUser();
  const [fee, profile] = await Promise.all([getFee(user.id, (await params).feeId), getProfile(user.id)]);
  if (!fee) notFound();
  const s = fee.summary;
  const money = (cents: number) => formatMoney(cents, fee.currency);
  const today = toDateOnlyValue(todayDateOnly(new Date(), profile.timezone));
  const self = `/fees/${fee.id}`;

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Fees", href: "/fees" }, { label: fee.label }]} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
              {fee.label} <FeeStatusBadge status={s.status} />
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[FEE_KIND_LABELS[fee.kind], fee.term?.name, fee.dueDate ? `Due ${formatDateOnly(fee.dueDate)}` : "No due date"].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex gap-1">
            <Link href={`${self}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit
            </Link>
            <ConfirmSubmit
              action={deleteFeeAction}
              fields={{ id: fee.id }}
              confirmMessage={`Delete "${fee.label}" with its ${fee.payments.length} recorded payments and reminders? This can't be undone.`}
              className={`${buttonStyles.ghost} hover:text-danger`}
            >
              <Trash2 className="size-4" />
              Delete
            </ConfirmSubmit>
          </div>
        </div>
      </div>

      <section aria-labelledby="balance-heading" className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h2 id="balance-heading" className="text-sm font-semibold">By your records</h2>
        <dl className="mt-3 grid max-w-md grid-cols-2 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Fee</dt>
          <dd className="text-right tabular-nums">{money(s.owedCents)}</dd>
          <dt className="text-muted-foreground">Payments</dt>
          <dd className="text-right tabular-nums">− {money(s.paidCents)}</dd>
          {s.discountCents > 0 && (
            <>
              <dt className="text-muted-foreground">Discounts and scholarships</dt>
              <dd className="text-right tabular-nums">− {money(s.discountCents)}</dd>
            </>
          )}
          {s.refundCents > 0 && (
            <>
              <dt className="text-muted-foreground">Refunds</dt>
              <dd className="text-right tabular-nums">+ {money(s.refundCents)}</dd>
            </>
          )}
          <dt className="border-t border-border pt-1 font-medium">{s.balanceCents < 0 ? "Paid more than owed" : "Still to pay"}</dt>
          <dd className="border-t border-border pt-1 text-right font-semibold tabular-nums">{money(Math.abs(s.balanceCents))}</dd>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">Worked out from the payments you recorded below. CoursePilot doesn&rsquo;t check them with your university.</p>
        {fee.note && <p className="mt-3 text-sm">{fee.note}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Card title="Payment history">
            {fee.payments.length === 0 ? (
              <EmptyState message="Nothing recorded yet. Add a payment, discount or refund below." />
            ) : (
              <ul className="divide-y divide-border text-sm">
                {fee.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2">
                    <div>
                      <p className="font-medium">
                        {PAYMENT_KIND_LABELS[p.kind]}: <span className="tabular-nums">{money(toCents(p.amount))}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[formatDateOnly(p.paidOn), p.method, p.reference ? `Ref. ${p.reference}` : null, p.note].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <form action={deletePaymentAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="feeItemId" value={fee.id} />
                      <button type="submit" className={`${buttonStyles.ghost} px-2 hover:text-danger`} aria-label={`Remove ${PAYMENT_KIND_LABELS[p.kind].toLowerCase()} of ${money(toCents(p.amount))} on ${formatDateOnly(p.paidOn)}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Record a payment" description="Receipts can be attached once private file storage is built (next step).">
            <PaymentForm feeItemId={fee.id} currency={fee.currency} today={today} />
          </Card>
        </div>
        <ReminderPanel userId={user.id} targetType="fee" targetId={fee.id} itemAt={fee.dueDate} timeZone={profile.timezone} returnTo={self} />
      </div>
    </div>
  );
}
