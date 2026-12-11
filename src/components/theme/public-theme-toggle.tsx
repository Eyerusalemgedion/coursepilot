"use client";

import { useSyncExternalStore } from "react";
import { applyTheme, readThemeCookie, type ThemeChoice } from "@/lib/theme";
import { ThemeToggle } from "./theme-toggle";

// Theme toggle for signed-out pages (landing, sign-in, sign-up). There is no
// profile here, so the choice is kept in this device's cookie only.
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getSnapshot = (): ThemeChoice => readThemeCookie() ?? "system";
const getServerSnapshot = (): ThemeChoice => "system";

export function PublicThemeToggle({ className }: { className?: string }) {
  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <ThemeToggle
      className={className}
      value={value}
      onChange={(choice) => {
        applyTheme(choice);
        listeners.forEach((fn) => fn());
      }}
    />
  );
}
