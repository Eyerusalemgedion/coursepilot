import Link from "next/link";
import { CompactActivityList, type ActivityListItem } from "@/components/journal/activity-list";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Recent journal entries on a course or space page (H2): entries linked to it
 * directly or through one of its topics, with a link to all of them on the
 * Journal (the same filter).
 */
export function JournalCard({ items, scope, timeZone }: { items: ActivityListItem[]; scope: { kind: "course" | "space"; id: string }; timeZone: string }) {
  const param = `${scope.kind}=${scope.id}`;
  return (
    <Card
      title="Journal"
      description={`What you recorded about this ${scope.kind}, or one of its topics.`}
      action={
        items.length > 0 ? (
          <Link href={`/journal?${param}`} className="shrink-0 text-xs font-medium text-primary hover:underline">
            See all
          </Link>
        ) : undefined
      }
    >
      {items.length > 0 ? (
        <CompactActivityList items={items} timeZone={timeZone} />
      ) : (
        <EmptyState message="Nothing recorded yet." actionLabel="Record learning" actionHref={`/journal/new?${param}`} />
      )}
    </Card>
  );
}
