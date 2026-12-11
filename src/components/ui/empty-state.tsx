import Link from "next/link";

type EmptyStateProps = {
  message: string;
  actionLabel?: string;
  actionHref?: string;
};

// What a list shows before it has any data. It explains what will appear and
// points to the action that creates it, instead of showing sample data.
export function EmptyState({ message, actionLabel, actionHref }: EmptyStateProps) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface-muted/50 px-4 py-5 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {actionLabel && actionHref && (
        <Link href={actionHref} className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
