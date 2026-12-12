# CoursePilot design system

The rules and tokens every screen follows. Approved by reem on 2026-12-11
(palette "Slate & Cobalt", chosen from four proposals). The tokens live in
`src/app/globals.css`; this file explains them. If the two disagree,
`globals.css` is the truth and this file needs fixing.

## Principles

- **Calm and readable.** CoursePilot is opened many times a day, often late and
  under deadline pressure. Quiet surfaces, one action colour, strong text contrast.
- **No purple.** No purple, violet, lavender or purple gradients anywhere.
- **Colour means something.** Cobalt = "you can act here". Green, amber, red and
  teal-blue are reserved for status (done, due soon, overdue/error, information).
  Never use a status colour for decoration.
- **Tokens only.** Components use token names (`bg-card`,
  `text-muted-foreground`, `bg-warning-soft`, ...), never raw colours or
  Tailwind palette classes like `bg-blue-600`.
- **Accessible by default.** WCAG 2.2 AA in both themes (see
  `docs/ACCESSIBILITY.md`). Every pairing below is measured.

## Themes

Three choices: **Light**, **Dark** and **System** (follow the operating system).

| Where | What it does |
|---|---|
| `<html data-theme="light\|dark">` | What the page shows. No attribute = System. |
| Cookie `cp-theme` | This device's choice. An inline script in `<head>` (`src/lib/theme.ts`) applies it before the first paint, so there is no flash of the wrong theme. |
| `Profile.theme` | The signed-in user's choice on every device. The app shell copies it into the cookie when they differ. |

Controls: the Light / Dark / System buttons in the sidebar (top bar on phones),
on the landing and sign-in pages, and the Theme field in Settings. All three
stay in step.

The dark theme is designed on its own, not inverted: tinted near-black
surfaces (`#0b1017` page, `#121923` cards, `#18212c` menus) so depth comes from
lighter surfaces instead of shadows, and lighter, slightly desaturated accents
so they don't glare. Text is off-white (`#e7ecf2`), never pure white.

## Colour tokens

| Role | Token (Tailwind class) | Light | Dark |
|---|---|---|---|
| Page background | `background` | `#f6f7f9` | `#0b1017` |
| Primary text | `foreground` | `#0f1a2b` | `#e7ecf2` |
| Surface (cards, nav) | `card` (`surface`) | `#ffffff` | `#121923` |
| Elevated surface (menus, dialogs, popovers) | `popover` | `#ffffff` | `#18212c` |
| Muted surface (hover, empty states) | `muted` (`surface-muted`) | `#edf0f4` | `#19222d` |
| Muted / secondary text | `muted-foreground` | `#526072` | `#94a0b0` |
| Primary action | `primary` | `#1f4fcf` | `#80a3ff` |
| Primary action, hover | `primary-hover` | `#1a41ad` | `#9db8ff` |
| Text on primary | `primary-foreground` | `#ffffff` | `#08122d` |
| Secondary action | `secondary` / `secondary-foreground` | `#e7ecf3` / `#16243a` | `#1c2532` / `#dce4ee` |
| Accent surface (active nav, selected) | `accent` / `accent-foreground` | `#e6edfc` / `#1b3d9b` | `#172548` / `#abc2ff` |
| Accent colour (illustrations, non-text) | `accent-strong` | `#3b6cf0` | `#5b84f5` |
| Border / divider (decorative) | `border` | `#dce2ea` | `#243040` |
| Input border (must be 3:1) | `input` | `#8590a1` | `#5f6e82` |
| Focus ring | `ring` | `#1f4fcf` | `#8fb0ff` |
| Error / destructive | `destructive` (`danger`) / `danger-soft` | `#b42318` / `#fdebe9` | `#f4877c` / `#341a18` |
| Text on destructive button | `destructive-foreground` | `#ffffff` | `#121923` |
| Success | `success` / `success-soft` | `#16703f` / `#e4f4ea` | `#5ecf94` / `#0f2a1d` |
| Warning (due soon) | `warning` / `warning-soft` | `#8e5600` / `#fcf1dc` | `#e9b04e` / `#2d2210` |
| Information | `info` / `info-soft` | `#0b6585` / `#e2f1f6` | `#6cc3e6` / `#0e2733` |
| Chart: main series | `chart-1` | `#1f4fcf` | `#80a3ff` |
| Chart: second series | `chart-2` | `#64748b` | `#7c8a9e` |
| Chart: base / track | `chart-3` | `#c5cfdd` | `#2c3a4c` |

Usage rules:

- One primary button per area. Other actions are secondary, outline or ghost.
- Status always has an icon or word as well as colour (never colour alone).
- A status message uses its colour on its own `-soft` tint, e.g.
  `bg-warning-soft text-warning`.
- `border` is for separating surfaces only. Form controls use `border-input`.
- Charts use `chart-1` for the thing that matters, `chart-2` for comparison,
  `chart-3` for the rest. Status colours in charts only when the data is a status.

## Measured contrast

Text needs 4.5:1 (WCAG 1.4.3). Focus rings, input borders and chart marks need
3:1 against what is next to them (WCAG 1.4.11).

| Pairing | Needs | Light | Dark |
|---|---|---|---|
| Body text on page | 4.5:1 | 16.29 | 16.06 |
| Body text on card | 4.5:1 | 17.46 | 14.87 |
| Muted text on card | 4.5:1 | 6.41 | 6.66 |
| Muted text on page | 4.5:1 | 5.98 | 7.19 |
| Muted text on muted surface | 4.5:1 | 5.61 | 6.05 |
| Primary button label | 4.5:1 | 6.82 | 7.58 |
| Primary button hover | 4.5:1 | 8.74 | 9.46 |
| Destructive button label | 4.5:1 | 6.57 | 7.24 |
| Links on card | 4.5:1 | 6.82 | 7.23 |
| Links on page | 4.5:1 | 6.37 | 7.81 |
| Secondary button | 4.5:1 | 13.13 | 12.04 |
| Active nav / accent chip | 4.5:1 | 8.18 | 8.53 |
| Success text on its tint | 4.5:1 | 5.38 | 7.91 |
| Success text on card | 4.5:1 | 6.13 | 9.11 |
| Warning text on its tint | 4.5:1 | 5.39 | 8.00 |
| Warning text on card | 4.5:1 | 6.03 | 9.07 |
| Error text on its tint | 4.5:1 | 5.71 | 6.58 |
| Error text on card | 4.5:1 | 6.57 | 7.24 |
| Info text on its tint | 4.5:1 | 5.65 | 7.80 |
| Info text on card | 4.5:1 | 6.53 | 8.90 |
| Focus ring vs page | 3:1 | 6.37 | 8.92 |
| Focus ring vs card | 3:1 | 6.82 | 8.26 |
| Input border vs card | 3:1 | 3.23 | 3.40 |
| Chart series 1 vs card | 3:1 | 6.82 | 7.23 |
| Chart series 2 vs card | 3:1 | 4.76 | 5.03 |

## Typography

- Font: Geist (sans) and Geist Mono, loaded with `next/font`.
- Scale: page title 24px (`text-2xl`, 30px on wide screens at most); section
  heading 18px (`text-lg`); card title 14 to 16px semibold; body 14 to 16px;
  meta 12 to 13px. Nothing smaller than 12px.
- Weights: 600 for headings, 500 for labels and buttons, 400 for text.
- Use tabular numbers (`tabular-nums`) for dates, grades and counts in lists.
- Sentence case for headings, buttons and labels.

## Spacing, shape and depth

- Spacing on Tailwind's 4px scale; card padding 16 to 20px, gaps 8 / 12 / 16 / 24px.
- Radius: 6px controls, 8px buttons and inputs, 12px cards. Nothing pill-shaped
  except badges.
- Borders separate surfaces. Shadows only for things that float (menus,
  dialogs, popovers). No gradients.
- Motion: colour transitions only, off under `prefers-reduced-motion`.

## Imagery

- **Where:** onboarding, empty states and first-use feature introductions. Not
  on routine dashboard cards.
- **Style:** one flat illustration style built from the colour tokens, so it
  follows the theme. No stock photos, no AI-generated people.
- **Learning Spaces:** a small icon tile per subject (Lucide icon on
  `accent`), not photos.
- **Institutions:** initials badge until the student uploads their university's
  real logo. Never draw or guess a logo.
- **Resources:** real previews only (PDF first page, video thumbnail, site
  icon), generated from the student's own files and links.
- **Every image:** responsive (`next/image`), sized so it doesn't push content
  below the fold, and with alt text that says what it shows (or empty alt if it
  is purely decorative).

### What is built (roadmap 1.17)

- `src/components/illustrations/illustrations.tsx`: the illustration set, as
  inline SVG components that use only CSS variables (a unit test enforces
  this). Spot illustrations: `inbox`, `tasks`, `courses`, `calendar`,
  `reminders`, `fees`, `done`, `studies`. Hero: `SetupHero`.
- `<EmptyState illustration="tasks" ... />` adds a spot illustration (96 x 72,
  `aria-hidden`, because the message says the same thing). It is used once per
  page, on the page's main list: Academic courses, course history, Your
  studies, Tasks, Calendar, Deadlines (all submitted), a course's assignments
  (all submitted), Reminders, Fees and the Inbox (not when filters hide
  everything). Dashboard cards stay text-only.
- Guided setup shows `SetupHero` beside the title from the `sm` breakpoint up.
  It is hidden on phones so the steps stay above the fold, and the finished
  screen shows `done`.
- `InstitutionBadge` (`institution-badge.tsx`) shows initials, from the short
  name when it is 5 characters or fewer, or else from the first letters of the
  name, skipping "of", "the" and similar. It is decorative because the name is
  always next to it.
- Not yet, because the features don't exist: subject tiles for Learning Spaces
  and previews for Library resources. They follow the same rules when Phase 3
  builds them.

To add an illustration: draw it on the 120 x 90 grid with the `Spot` wrapper,
use only the colours in the `c` map, add it to `EMPTY_ILLUSTRATIONS`, and
check it in both themes.

## Checklist for a new screen

1. Only token classes; no raw colours.
2. Looks right in Light, Dark and System (switch with the toggle).
3. Added to `e2e/accessibility.spec.ts`, which runs axe in both themes.
4. Empty, loading and error states designed, not left blank.
