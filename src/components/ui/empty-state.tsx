import Link from "next/link";
import { EMPTY_ILLUSTRATIONS, type EmptyIllustration } from "@/components/illustrations/illustrations";

type EmptyStateProps = {
  message: string;
  actionLabel?: string;
  actionHref?: string;
  /**
   * Optional spot illustration. Use it for a page's main list only, not for
   * every card on a page (see docs/DESIGN.md, "Imagery").
   */
  illustration?: EmptyIllustration;
};

// What a list shows before it has any data. It explains what will appear and
// points to the action that creates it, instead of showing sample data.
export function EmptyState({ message, actionLabel, actionHref, illustration }: EmptyStateProps) {
  const Illustration = illustration ? EMPTY_ILLUSTRATIONS[illustration] : null;
  return (
    <div
      className={`rounded-lg border border-dashed border-border bg-surface-muted/50 px-4 text-center ${Illustration ? "py-6" : "py-5"}`}
    >
      {Illustration && <Illustration className="mx-auto mb-2 h-auto w-20 sm:w-24" />}
      <p className="mx-auto max-w-prose text-sm text-muted-foreground">{message}</p>
      {actionLabel && actionHref && (
        <Link href={actionHref} className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
