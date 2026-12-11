import { Badge } from "@/components/ui/card";
import { FEE_STATUS_LABELS, type FeeStatus } from "@/lib/fees";

// Status in words, never colour alone, and never "verified": it describes the
// student's own records (ADR-031).
export function FeeStatusBadge({ status }: { status: FeeStatus }) {
  return <Badge>{FEE_STATUS_LABELS[status]}</Badge>;
}
