"use client";

import { useEffect, useState, useTransition } from "react";
import { applyTheme, type ThemeChoice } from "@/lib/theme";

// Holds the current theme choice for the signed-in shell.
// `saved` is the profile value from the server. The profile wins over this
// device's cookie, so a choice made on another device follows the user here.
// `save` persists a new choice (a server action); the theme changes on screen
// immediately and does not wait for it.
export function useThemeChoice(saved: ThemeChoice, save?: (choice: ThemeChoice) => Promise<unknown>) {
  const [choice, setChoice] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  const [, startTransition] = useTransition();

  // The profile changed on the server (e.g. Settings form): adopt it.
  // Adjusting state during render is React's recommended pattern for this.
  if (saved !== lastSaved) {
    setLastSaved(saved);
    setChoice(saved);
  }

  // Keep <html> and the cookie in step with the choice.
  useEffect(() => {
    applyTheme(choice);
  }, [choice]);

  function change(next: ThemeChoice) {
    setChoice(next);
    if (save) startTransition(() => void save(next));
  }

  return [choice, change] as const;
}
