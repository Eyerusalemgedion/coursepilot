import type { SVGProps } from "react";

// CoursePilot's illustration set (docs/DESIGN.md, "Imagery").
// One flat style, no people, drawn only from theme tokens, so every picture
// follows Light and Dark mode without separate image files. They are inline
// SVG: no extra request, nothing to optimise, and crisp at any size.
//
// Spot illustrations (EMPTY_ILLUSTRATIONS) are decorative: the text next to
// them says the same thing, so they are hidden from screen readers. The setup
// hero is the one meaningful picture and carries its own label.

const c = {
  surface: "var(--card)",
  muted: "var(--muted)",
  line: "var(--input)",
  soft: "var(--accent)",
  accent: "var(--accent-strong)",
  primary: "var(--primary)",
  base: "var(--chart-3)",
  ok: "var(--success)",
};

type Props = SVGProps<SVGSVGElement>;

function Spot({ children, ...props }: Props & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 120 90" width={96} height={72} aria-hidden="true" focusable="false" {...props}>
      <ellipse cx="60" cy="83" rx="42" ry="4.5" fill={c.muted} />
      {children}
    </svg>
  );
}

const stroke = { stroke: c.line, strokeWidth: 2.5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

/** An inbox tray with a letter above it. */
export function InboxIllustration(props: Props) {
  return (
    <Spot {...props}>
      <path d="M22 50 34 28h52l12 22v24a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4Z" fill={c.surface} {...stroke} />
      <path d="M22 50h22l5 8h22l5-8h22" fill="none" {...stroke} />
      <rect x="42" y="8" width="36" height="25" rx="3" fill={c.soft} stroke={c.accent} strokeWidth="2" />
      <path d="m43 10 17 12 17-12" fill="none" stroke={c.accent} strokeWidth="2" strokeLinejoin="round" />
    </Spot>
  );
}

/** A clipboard checklist with one item ticked. */
export function TasksIllustration(props: Props) {
  return (
    <Spot {...props}>
      <rect x="34" y="12" width="52" height="66" rx="5" fill={c.surface} {...stroke} />
      <rect x="48" y="7" width="24" height="10" rx="3" fill={c.base} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x="42" y={28 + i * 15} width="9" height="9" rx="2" fill={i === 0 ? c.primary : c.surface} stroke={i === 0 ? c.primary : c.line} strokeWidth="2" />
          <rect x="56" y={31 + i * 15} width={i === 1 ? 16 : 22} height="3.5" rx="1.75" fill={c.base} />
        </g>
      ))}
      <path d="m44.5 32.5 2 2 3.5-4" fill="none" stroke={c.surface} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Spot>
  );
}

/** Books on a shelf with an empty, dashed slot for the next one. */
export function CoursesIllustration(props: Props) {
  return (
    <Spot {...props}>
      <rect x="24" y="24" width="15" height="55" rx="2" fill={c.base} />
      <rect x="41" y="32" width="13" height="47" rx="2" fill={c.accent} />
      <rect x="56" y="18" width="15" height="61" rx="2" fill={c.primary} />
      <rect x="59" y="28" width="9" height="3" rx="1.5" fill={c.surface} opacity=".7" />
      <rect x="76" y="34" width="14" height="44" rx="2" fill="none" stroke={c.line} strokeWidth="2" strokeDasharray="4 3" transform="rotate(8 83 56)" />
    </Spot>
  );
}

/** A calendar page with one day marked. */
export function CalendarIllustration(props: Props) {
  return (
    <Spot {...props}>
      <rect x="28" y="16" width="64" height="62" rx="6" fill={c.surface} {...stroke} />
      <path d="M28 22a6 6 0 0 1 6-6h52a6 6 0 0 1 6 6v8H28Z" fill={c.soft} />
      <rect x="42" y="10" width="4" height="12" rx="2" fill={c.line} />
      <rect x="74" y="10" width="4" height="12" rx="2" fill={c.line} />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((col) => (
          <rect key={`${r}${col}`} x={36 + col * 13} y={38 + r * 12} width="9" height="7" rx="1.5" fill={r === 1 && col === 2 ? c.primary : c.muted} />
        )),
      )}
    </Spot>
  );
}

/** A quiet bell. */
export function RemindersIllustration(props: Props) {
  return (
    <Spot {...props}>
      <path d="M60 14a20 20 0 0 1 20 20v14l7 12H33l7-12V34a20 20 0 0 1 20-20Z" fill={c.surface} {...stroke} />
      <path d="M53 66a7 7 0 0 0 14 0" fill={c.accent} />
      <circle cx="60" cy="12" r="3.5" fill={c.line} />
      <path d="M90 22c3 3 4.5 7 4.5 11M30 22c-3 3-4.5 7-4.5 11" fill="none" stroke={c.base} strokeWidth="2.5" strokeLinecap="round" />
    </Spot>
  );
}

/** A receipt with a total line. */
export function FeesIllustration(props: Props) {
  return (
    <Spot {...props}>
      <path d="M38 10h44v68l-5.5-4-5.5 4-5.5-4-5.5 4-5.5-4-5.5 4-5.5-4-5.5 4Z" fill={c.surface} {...stroke} />
      <rect x="46" y="22" width="20" height="3.5" rx="1.75" fill={c.base} />
      <rect x="46" y="32" width="28" height="3.5" rx="1.75" fill={c.base} />
      <rect x="46" y="42" width="24" height="3.5" rx="1.75" fill={c.base} />
      <path d="M46 54h28" stroke={c.line} strokeWidth="2" strokeLinecap="round" />
      <rect x="58" y="60" width="16" height="5" rx="2.5" fill={c.primary} />
    </Spot>
  );
}

/** A finished checklist: used when a list is empty because everything is done. */
export function AllDoneIllustration(props: Props) {
  return (
    <Spot {...props}>
      <circle cx="60" cy="44" r="28" fill={c.soft} />
      <circle cx="60" cy="44" r="18" fill={c.surface} stroke={c.ok} strokeWidth="2.5" />
      <path d="m51.5 44.5 6 6 11-12" fill="none" stroke={c.ok} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </Spot>
  );
}

/** A building with columns, for institutions and studies. */
export function StudiesIllustration(props: Props) {
  return (
    <Spot {...props}>
      <path d="M26 34 60 14l34 20Z" fill={c.primary} />
      <rect x="28" y="34" width="64" height="6" rx="1" fill={c.base} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={34 + i * 15} y="42" width="7" height="28" rx="1.5" fill={c.surface} {...stroke} strokeWidth={2} />
      ))}
      <rect x="24" y="72" width="72" height="7" rx="2" fill={c.base} />
    </Spot>
  );
}

/** Three subject tiles on a board, with a dashed slot for a new one. */
export function SpacesIllustration(props: Props) {
  return (
    <Spot {...props}>
      <rect x="18" y="14" width="84" height="64" rx="6" fill={c.surface} {...stroke} />
      <rect x="28" y="24" width="28" height="20" rx="4" fill={c.primary} />
      <path d="m37 31-4 3 4 3m10-6 4 3-4 3" fill="none" stroke={c.surface} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="64" y="24" width="28" height="20" rx="4" fill={c.soft} stroke={c.accent} strokeWidth="2" />
      <circle cx="78" cy="34" r="5" fill="none" stroke={c.accent} strokeWidth="2" />
      <rect x="28" y="50" width="28" height="20" rx="4" fill={c.base} />
      <rect x="34" y="58" width="16" height="3.5" rx="1.75" fill={c.surface} />
      <rect x="64" y="50" width="28" height="20" rx="4" fill="none" stroke={c.line} strokeWidth="2" strokeDasharray="4 3" />
      <path d="M78 55v10m-5-5h10" fill="none" stroke={c.line} strokeWidth="2" strokeLinecap="round" />
    </Spot>
  );
}

export const EMPTY_ILLUSTRATIONS = {
  inbox: InboxIllustration,
  tasks: TasksIllustration,
  courses: CoursesIllustration,
  calendar: CalendarIllustration,
  reminders: RemindersIllustration,
  fees: FeesIllustration,
  done: AllDoneIllustration,
  studies: StudiesIllustration,
  spaces: SpacesIllustration,
} as const;

export type EmptyIllustration = keyof typeof EMPTY_ILLUSTRATIONS;

/**
 * Onboarding hero: a paper plane flying from a stack of books to a calendar,
 * i.e. "from your courses to your schedule". Meaningful, so it has a label.
 */
export function SetupHero(props: Props) {
  return (
    <svg viewBox="0 0 300 170" role="img" aria-label="A paper plane flying from a stack of books to a calendar" {...props}>
      <rect x="0" y="140" width="300" height="2" rx="1" fill={c.muted} />
      <rect x="24" y="118" width="86" height="22" rx="3" fill={c.base} />
      <rect x="32" y="98" width="74" height="20" rx="3" fill={c.accent} />
      <rect x="20" y="80" width="80" height="18" rx="3" fill={c.primary} />
      <rect x="30" y="86" width="40" height="3" rx="1.5" fill={c.surface} opacity=".7" />
      <rect x="186" y="40" width="96" height="100" rx="8" fill={c.surface} stroke={c.line} strokeWidth="2" />
      <path d="M186 48a8 8 0 0 1 8-8h80a8 8 0 0 1 8 8v14h-96Z" fill={c.soft} />
      <rect x="206" y="32" width="5" height="16" rx="2.5" fill={c.line} />
      <rect x="257" y="32" width="5" height="16" rx="2.5" fill={c.line} />
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((col) => (
          <rect key={`${r}${col}`} x={198 + col * 20} y={72 + r * 16} width="12" height="9" rx="2" fill={r === 2 && col === 2 ? c.primary : c.muted} />
        )),
      )}
      <path d="M70 72C100 10 160 10 196 58" fill="none" stroke={c.line} strokeWidth="2" strokeDasharray="4 6" strokeLinecap="round" />
      <path d="m150 22 34-6-12 30-6-12z" fill={c.primary} />
      <path d="m166 34 6 12 4-10z" fill="var(--primary-hover)" />
    </svg>
  );
}
