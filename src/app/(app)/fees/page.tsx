import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly } from "@/lib/dates";
import { formatMoney } from "@/lib/fees";
import { FeeForm } from "@/modules/fees/forms";
import { FeeStatusBadge } from "@/modules/fees/parts";
import { FEE_KIND_LABELS } from "@/modules/fees/schema";
import { lastCurrency, listFees } from "@/modules/fees/service";
import { listTerms } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Fees" };

export default async function FeesPage() {
  const user = await requireUser();
  const [{ fees, totals }, terms, currency] = await Promise.all([listFees(user.id), listTerms(user.id), lastCurrency(user.id)]);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Fees</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Your own record of fees and payments. CoursePilot doesn&rsquo;t check payments with your university and never takes or sends money.
        </p>
      </header>

      {totals.length > 0 && (
        <section aria-labelledby="totals-heading" className="space-y-3">
          <h2 id="totals-heading" className="text-lg font-semibold">By your records</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {totals.map((t) => (
              <li key={t.currency} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                <p className="text-xs font-medium text-muted-foreground">{t.currency}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(t.outstandingCents, t.currency)}</p>
                <p className="text-sm text-muted-foreground">still to pay</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 text-xs">
                  <dt className="text-muted-foreground">Total fees</dt>
                  <dd className="text-right tabular-nums">{formatMoney(t.owedCents, t.currency)}</dd>
                  <dt className="text-muted-foreground">Paid or waived</dt>
                  <dd className="text-right tabular-nums">{formatMoney(t.settledCents, t.currency)}</dd>
                  {t.creditCents > 0 && (
                    <>
                      <dt className="text-muted-foreground">Paid more than owed</dt>
                      <dd className="text-right tabular-nums">{formatMoney(t.creditCents, t.currency)}</dd>
                    </>
                  )}
                </dl>
              </li>
            ))}
          </ul>
          {totals.length > 1 && <p className="text-xs text-muted-foreground">Each currency is totalled on its own; CoursePilot doesn&rsquo;t convert between them.</p>}
        </section>
      )}

      <section aria-labelledby="fees-heading" className="space-y-3">
        <h2 id="fees-heading" className="text-lg font-semibold">Your fees</h2>
        {fees.length === 0 ? (
          <EmptyState illustration="fees" message="No fees yet. Add tuition or any other fee below, then record what you pay." />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
            {fees.map((f) => (
              <li key={f.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={`/fees/${f.id}`} className="font-medium hover:underline">{f.label}</Link>
                    <FeeStatusBadge status={f.summary.status} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[FEE_KIND_LABELS[f.kind], f.term?.name, f.dueDate ? `Due ${formatDateOnly(f.dueDate)}` : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <p className="text-sm tabular-nums sm:text-right">
                  <span className="font-medium">{formatMoney(Math.max(f.summary.balanceCents, 0), f.currency)}</span>
                  <span className="text-muted-foreground"> left of {formatMoney(f.summary.owedCents, f.currency)}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card title="Add a fee" description="What you owe, for example tuition for a semester. Record payments on the fee's page.">
        <FeeForm
          terms={terms.map((t) => ({ id: t.id, name: t.name }))}
          initial={{ label: "", kind: "TUITION", amount: "", currency: currency ?? "", termId: "", dueDate: "", note: "" }}
        />
      </Card>
    </div>
  );
}
