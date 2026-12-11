import type { ReactNode } from "react";

type CardProps = {
  title: string;
  description?: string;
  badge?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Card({ title, description, badge, action, children, className = "" }: CardProps) {
  return (
    <section
      className={`rounded-xl border border-border bg-surface p-5 shadow-sm ${className}`}
      aria-labelledby={slug(title)}
    >
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 id={slug(title)} className="flex items-center gap-2 text-sm font-semibold">
            {title}
            {badge && <Badge>{badge}</Badge>}
          </h3>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      {children}
    </span>
  );
}

function slug(text: string) {
  return `card-${text.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}
