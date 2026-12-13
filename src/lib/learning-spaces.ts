// Subject icons and colours for Learning Spaces (ADR-036).
//
// The database stores only the *name* of an icon or colour from these lists.
// Rendering always goes through `spaceIcon()` / `spaceColor()`, which fall back
// to a default for unknown names, so a bad value in the database can never
// produce an arbitrary class name or a raw colour.
//
// Colours reuse the theme's existing text-on-tint pairs (docs/DESIGN.md
// "Measured contrast"), so every tile already passes 4.5:1 in light and dark
// themes without new tokens.

export const SPACE_ICONS = [
  ["code", "Code"],
  ["terminal", "Terminal"],
  ["database", "Database"],
  ["cpu", "Computer hardware"],
  ["globe", "Web"],
  ["smartphone", "Mobile"],
  ["calculator", "Calculator"],
  ["sigma", "Maths"],
  ["flask", "Chemistry"],
  ["atom", "Physics"],
  ["dna", "Biology"],
  ["microscope", "Lab science"],
  ["leaf", "Nature"],
  ["languages", "Languages"],
  ["message", "Speaking"],
  ["book", "Reading"],
  ["pen", "Writing"],
  ["feather", "Literature"],
  ["palette", "Art and design"],
  ["music", "Music"],
  ["camera", "Photography"],
  ["film", "Film"],
  ["landmark", "History"],
  ["scale", "Law"],
  ["briefcase", "Business"],
  ["chart", "Economics and data"],
  ["brain", "Psychology"],
  ["heart", "Health"],
  ["dumbbell", "Fitness"],
  ["wrench", "Engineering"],
  ["lightbulb", "Ideas"],
  ["graduation", "Study skills"],
  ["shapes", "Other"],
  ["compass", "Exploring"],
] as const;

export type SpaceIconName = (typeof SPACE_ICONS)[number][0];
export const SPACE_ICON_NAMES = SPACE_ICONS.map(([name]) => name) as unknown as readonly [SpaceIconName, ...SpaceIconName[]];
export const DEFAULT_SPACE_ICON: SpaceIconName = "book";

export const SPACE_COLORS = [
  // [name, label, tile classes]
  ["cobalt", "Cobalt", "bg-accent text-accent-foreground"],
  ["teal", "Teal", "bg-info-soft text-info"],
  ["green", "Green", "bg-success-soft text-success"],
  ["amber", "Amber", "bg-warning-soft text-warning"],
  ["red", "Red", "bg-danger-soft text-danger"],
  ["slate", "Slate", "bg-muted text-muted-foreground"],
] as const;

export type SpaceColorName = (typeof SPACE_COLORS)[number][0];
export const SPACE_COLOR_NAMES = SPACE_COLORS.map(([name]) => name) as unknown as readonly [SpaceColorName, ...SpaceColorName[]];
export const DEFAULT_SPACE_COLOR: SpaceColorName = "cobalt";

export function spaceIcon(name: string): { name: SpaceIconName; label: string } {
  const found = SPACE_ICONS.find(([n]) => n === name) ?? SPACE_ICONS.find(([n]) => n === DEFAULT_SPACE_ICON)!;
  return { name: found[0], label: found[1] };
}

export function spaceColor(name: string): { name: SpaceColorName; label: string; tile: string } {
  const found = SPACE_COLORS.find(([n]) => n === name) ?? SPACE_COLORS[0];
  return { name: found[0], label: found[1], tile: found[2] };
}

export const GOAL_STATUS_LABELS = { OPEN: "Open", DONE: "Done", DROPPED: "Dropped" } as const;

// Understanding levels for topics (L2). The student sets these; nothing in
// CoursePilot raises them automatically (PRD principle 5: evidence over scores).
export const UNDERSTANDING_LEVELS = [
  ["ENCOUNTERED", "Encountered", "I've come across it."],
  ["STUDYING", "Studying", "I'm learning it now."],
  ["PRACTICED", "Practiced", "I've used it in exercises."],
  ["DEMONSTRATED", "Demonstrated", "I've shown I can do it, for example in a project or exam."],
  ["NEEDS_REVIEW", "Needs review", "I'm unsure or have forgotten some of it."],
] as const;

export type UnderstandingLevel = (typeof UNDERSTANDING_LEVELS)[number][0];
export const UNDERSTANDING_VALUES = UNDERSTANDING_LEVELS.map(([v]) => v) as unknown as readonly [UnderstandingLevel, ...UnderstandingLevel[]];
export const UNDERSTANDING_LABELS = Object.fromEntries(UNDERSTANDING_LEVELS.map(([v, l]) => [v, l])) as Record<UnderstandingLevel, string>;

/**
 * "Overdue by 2 days", "Due today", "Due tomorrow", "Due in 5 days" for a goal's
 * target date. Both dates are calendar dates (UTC midnight, see todayDateOnly).
 */
export function goalDueLabel(target: Date, today: Date): string {
  const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return `Overdue by ${-days} day${days === -1 ? "" : "s"}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}
