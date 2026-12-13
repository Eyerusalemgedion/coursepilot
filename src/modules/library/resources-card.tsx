import Link from "next/link";
import { Plus } from "lucide-react";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { Card } from "@/components/ui/card";
import type { ResourceTypeName } from "@/lib/resources";

type Item = {
  resource: { id: string; title: string; type: ResourceTypeName; domain: string | null; author: string | null; file: { mimeType: string; sizeBytes: number } | null };
  via: string[];
  direct: boolean;
};

/** Library entries linked to a space or course (directly or through one of its topics). */
export function ResourcesCard({ items, addHref, what }: { items: Item[]; addHref: string; what: "space" | "course" }) {
  return (
    <Card
      title="Resources"
      description={`From your Library, linked to this ${what} or to one of its topics.`}
      action={
        <Link href={addHref} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <Plus className="size-3.5" />
          Add a resource
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing linked yet. <Link href={addHref} className="font-medium text-primary hover:underline">Save a link, video, book, note or file</Link> for this {what}.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {items.map(({ resource: r, via, direct }) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2">
              <ResourceTile type={r.type} mimeType={r.file?.mimeType} size="sm" />
              <div className="min-w-0 flex-1">
                <Link href={`/library/${r.id}`} className="block truncate text-sm font-medium hover:underline">{r.title}</Link>
                <p className="truncate text-xs text-muted-foreground">
                  {resourceMeta(r)}
                  {via.length > 0 && ` · ${direct ? "also " : ""}via ${via.join(", ")}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
