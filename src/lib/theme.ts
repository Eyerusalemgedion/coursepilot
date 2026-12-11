// Theme choice shared by the server (profile setting) and the browser (cookie).
//
// Where the choice lives:
//  - <html data-theme="light|dark">: what the page shows. No attribute means
//    "follow the operating system" (globals.css uses prefers-color-scheme).
//  - cookie `cp-theme`: this device's last choice. The inline script below
//    reads it before the first paint, so there is no flash of the wrong theme,
//    and the pages stay statically rendered (the server never reads it).
//  - Profile.theme in the database: the signed-in user's choice across
//    devices. The app shell copies it into the cookie when they differ.

export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_COOKIE = "cp-theme";
const ONE_YEAR = 60 * 60 * 24 * 365;

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return typeof value === "string" && (THEME_CHOICES as readonly string[]).includes(value);
}

/** Profile stores LIGHT / DARK / SYSTEM; the browser uses lower case. */
export function themeFromProfile(value: string): ThemeChoice {
  const lower = value.toLowerCase();
  return isThemeChoice(lower) ? lower : "system";
}

// Runs in <head> before anything is painted. Kept tiny and dependency-free.
export const THEME_INIT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/);if(m)document.documentElement.setAttribute("data-theme",m[1])}catch(e){}})()`;

/** Browser only: show the theme now and remember it on this device. */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
  document.cookie = `${THEME_COOKIE}=${choice}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`;
}

/** Browser only: the choice saved on this device, if any. */
export function readThemeCookie(): ThemeChoice | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`));
  return match && isThemeChoice(match[1]) ? match[1] : null;
}
