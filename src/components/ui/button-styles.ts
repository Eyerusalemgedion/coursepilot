// Shared button styles. Exported as class names so they work on both
// <button> and <Link> elements.
const base =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export const buttonStyles = {
  primary: `${base} bg-primary text-primary-foreground hover:bg-primary-hover`,
  secondary: `${base} border border-border bg-surface text-foreground hover:bg-surface-muted`,
  ghost: `${base} text-muted-foreground hover:bg-surface-muted hover:text-foreground`,
};
