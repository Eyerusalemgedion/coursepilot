import { describe, expect, it } from "vitest";
import { isThemeChoice, THEME_COOKIE, THEME_INIT_SCRIPT, themeFromProfile } from "./theme";

describe("theme helpers", () => {
  it("accepts only light, dark and system", () => {
    expect(["light", "dark", "system"].every(isThemeChoice)).toBe(true);
    expect(isThemeChoice("LIGHT")).toBe(false);
    expect(isThemeChoice("neon")).toBe(false);
    expect(isThemeChoice(undefined)).toBe(false);
  });

  it("maps profile values to browser values", () => {
    expect(themeFromProfile("DARK")).toBe("dark");
    expect(themeFromProfile("LIGHT")).toBe("light");
    expect(themeFromProfile("SYSTEM")).toBe("system");
    expect(themeFromProfile("SOMETHING_ELSE")).toBe("system");
  });
});

// The head script runs before React; test it against a fake document.
function runScript(cookie: string) {
  const attrs: Record<string, string> = {};
  const document = {
    cookie,
    documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) },
  };
  new Function("document", THEME_INIT_SCRIPT)(document);
  return attrs["data-theme"];
}

describe("theme init script", () => {
  it("applies a saved light or dark choice", () => {
    expect(runScript(`a=1; ${THEME_COOKIE}=dark; b=2`)).toBe("dark");
    expect(runScript(`${THEME_COOKIE}=light`)).toBe("light");
  });

  it("leaves the page on the system theme otherwise", () => {
    expect(runScript("")).toBeUndefined();
    expect(runScript(`${THEME_COOKIE}=system`)).toBeUndefined();
    expect(runScript(`${THEME_COOKIE}=dark-ish`)).toBeUndefined();
    expect(runScript(`x${THEME_COOKIE}=dark`)).toBeUndefined();
  });
});
