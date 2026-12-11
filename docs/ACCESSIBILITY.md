# Accessibility — CoursePilot

**Target:** WCAG 2.2 level AA. Source of truth: the W3C
[How to Meet WCAG 2.2 (Quick Reference)](https://www.w3.org/WAI/WCAG22/quickref/?versions=2.2&levels=a,aa).
This file is our working checklist distilled from it; when in doubt, read the
linked success criterion (SC).

## How we check

| Layer | Tool | What it catches |
|---|---|---|
| Automated | `e2e/accessibility.spec.ts` runs [axe-core](https://github.com/dequelabs/axe-core) via `@axe-core/playwright` on every public and signed-in page, light and dark theme, desktop and mobile. Tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`. | Contrast, missing labels and names, invalid ARIA, duplicate IDs, missing `lang`, some landmark/heading issues. Roughly a third of WCAG. |
| Manual | This checklist, before each PR that changes UI | Everything a machine can't judge: keyboard flow, focus order, meaning of text, motion, error recovery. |

A passing axe run does **not** mean a page is accessible. It means no
automatically detectable problems were found.

## Checklist for every UI change

Legend: ✅ in place today · ☐ check on every change.

### Perceivable
- ☐ **1.1.1 Non-text content (A)**: meaningful images/icons have a text alternative; decorative ones are hidden (Lucide icons are `aria-hidden` by default, so an icon-only button needs `aria-label`).
- ☐ **1.3.1 Info and relationships (A)**: real headings (`h1`→`h2` in order), lists, `<label>` for every input, tables with `<th>`.
- ☐ **1.3.5 Identify input purpose (AA)**: `autoComplete` on name/email/password fields. ✅ auth forms.
- ☐ **1.4.1 Use of colour (A)**: never colour alone for status (add text or an icon).
- ☐ **1.4.3 Contrast (AA)**: text ≥ 4.5:1 (large text ≥ 3:1). Use tokens from `globals.css`; don't lower contrast with opacity (`text-muted-foreground/80` failed axe once).
- ☐ **1.4.4 Resize text / 1.4.10 Reflow (AA)**: usable at 200% zoom and at 320 px wide without horizontal scrolling.
- ☐ **1.4.11 Non-text contrast (AA)**: input borders, focus rings and icons that carry meaning ≥ 3:1.
- ☐ **1.4.13 Content on hover or focus (AA)**: tooltips/popovers are dismissible (Esc), hoverable, and persistent.

### Operable
- ☐ **2.1.1 Keyboard (A) / 2.1.2 No keyboard trap (A)**: everything works with Tab, Shift+Tab, Enter, Space, Esc, arrow keys where expected.
- ✅ **2.4.1 Bypass blocks (A)**: "Skip to content" link (covered by E2E).
- ☐ **2.4.2 Page titled (A)**: every route sets a unique `metadata.title`.
- ☐ **2.4.3 Focus order (A)**: focus moves in reading order; dialogs move focus in and return it on close.
- ☐ **2.4.4 Link purpose (A)**: link text makes sense alone ("Set up the Academic Hub", not "Click here").
- ✅ **2.4.7 Focus visible (AA)**: global `:focus-visible` outline in `globals.css`. Don't remove it with `outline-none` unless a replacement ring is added.
- ☐ **2.4.11 Focus not obscured (AA, new in 2.2)**: sticky headers/footers must not cover the focused element (use `scroll-padding-top`).
- ☐ **2.5.3 Label in name (A)**: a control's accessible name contains its visible label.
- ☐ **2.5.7 Dragging movements (AA, new in 2.2)**: anything draggable (calendar, reorder lists) also has a click/keyboard alternative.
- ☐ **2.5.8 Target size (AA, new in 2.2)**: click/tap targets ≥ 24×24 CSS px, or spaced so a 24 px circle doesn't overlap another target.
- ☐ **2.2.2 Pause, stop, hide (A) / 2.3.3 motion**: respect `prefers-reduced-motion` for animations.

### Understandable
- ✅ **3.1.1 Language of page (A)**: `<html lang="en">`.
- ☐ **3.2.1 / 3.2.2 On focus / On input (A)**: focusing or changing a field never navigates or submits by itself.
- ☐ **3.2.6 Consistent help (A, new in 2.2)**: help links appear in the same place on every page.
- ✅ **3.3.1 Error identification (A) / 3.3.3 Error suggestion (AA)**: server-side field errors shown as text next to the field.
- ☐ **3.3.2 Labels or instructions (A)**: required fields and formats are stated before submit.
- ☐ **3.3.7 Redundant entry (A, new in 2.2)**: don't ask for the same information twice in one flow; prefill it.
- ☐ **3.3.8 Accessible authentication (AA, new in 2.2)**: no cognitive tests to sign in; allow paste and password managers. ✅ today (email + password, paste allowed).

### Robust
- ☐ **4.1.2 Name, role, value (A)**: custom widgets use proper roles/states. Prefer shadcn/ui components (built on Base UI) which handle this.
- ☐ **4.1.3 Status messages (AA)**: success/error messages that appear without a page load use `role="status"` or `role="alert"`.

## Known gaps
- Automated checks run only on pages that exist; each new page must be added to `e2e/accessibility.spec.ts`.
- No screen-reader pass (NVDA/VoiceOver) has been done yet. Planned for Phase 6 (Testing/Release).
