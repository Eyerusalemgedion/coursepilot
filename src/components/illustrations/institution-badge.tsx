import { cn } from "@/lib/utils";

// Stand-in for an institution's logo. CoursePilot never draws or guesses a
// university's logo (docs/DESIGN.md, "Imagery"), so it shows initials taken
// from the name the student typed. Decorative: the name is always next to it.

/** "Addis Ababa University" -> "AAU"; prefers the short name when there is one. */
export function institutionInitials(name: string, shortName?: string | null): string {
  const short = shortName?.trim();
  if (short && short.length <= 5) return short.toUpperCase();
  const words = name
    .split(/[\s\-–—,.&/()]+/)
    .filter((w) => w && !/^(of|the|and|for|de|du|la|le|des|di|der|und)$/i.test(w));
  const letters = words.map((w) => Array.from(w)[0]).join("");
  return (letters || Array.from(name.trim())[0] || "?").slice(0, 3).toUpperCase();
}

export function InstitutionBadge({ name, shortName, className }: { name: string; shortName?: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-xs font-semibold tracking-wide text-secondary-foreground",
        className,
      )}
    >
      {institutionInitials(name, shortName)}
    </span>
  );
}
