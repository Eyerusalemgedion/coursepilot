import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { toDateOnlyValue } from "@/lib/dates";
import { FeeForm } from "@/modules/fees/forms";
import { getFee } from "@/modules/fees/service";
import { listTerms } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit fee" };

export default async function EditFeePage({ params }: PageProps<"/fees/[feeId]/edit">) {
  const user = await requireUser();
  const [fee, terms] = await Promise.all([getFee(user.id, (await params).feeId), listTerms(user.id)]);
  if (!fee) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Fees", href: "/fees" }, { label: fee.label, href: `/fees/${fee.id}` }, { label: "Edit" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Edit fee</h1>
      </div>
      <Card title="Fee">
        <FeeForm
          id={fee.id}
          terms={terms.map((t) => ({ id: t.id, name: t.name }))}
          initial={{
            label: fee.label,
            kind: fee.kind,
            amount: fee.amount.toString(),
            currency: fee.currency,
            termId: fee.termId ?? "",
            dueDate: fee.dueDate ? toDateOnlyValue(fee.dueDate) : "",
            note: fee.note ?? "",
          }}
        />
      </Card>
    </div>
  );
}
