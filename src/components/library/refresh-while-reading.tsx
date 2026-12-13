"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * While a file's text is being read in the background, reloads the page's data
 * every few seconds so the status changes by itself. Gives up after two
 * minutes; the page then shows "Couldn't read" with Try again once reading has
 * been stuck long enough (READING_GIVE_UP_MS).
 */
export function RefreshWhileReading({ everyMs = 3000, forMs = 120_000 }: { everyMs?: number; forMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > forMs) clearInterval(timer);
      else router.refresh();
    }, everyMs);
    return () => clearInterval(timer);
  }, [router, everyMs, forMs]);
  return null;
}
