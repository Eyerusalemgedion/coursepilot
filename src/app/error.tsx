"use client";

import { useEffect } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { PublicThemeToggle } from "@/components/theme/public-theme-toggle";

// Shown when a page throws unexpectedly. The user sees an honest message and a
// way to retry; the error is logged rather than silently ignored.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = (error as { digest?: string } | null)?.digest;
  return (
    <main id="main" role="alert" className="relative flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <PublicThemeToggle className="absolute right-4 top-4" />
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-muted-foreground">
        This page could not be loaded. Please try again.
        {digest && <span className="mt-1 block text-xs">Reference: {digest}</span>}
      </p>
      <button type="button" onClick={() => retry()} className={`${buttonStyles.primary} mt-6`}>
        Try again
      </button>
    </main>
  );
}
