import Link from "next/link";
import { PublicThemeToggle } from "@/components/theme/public-theme-toggle";
import { buttonStyles } from "@/components/ui/button-styles";

// Header and footer shared by the public pages (landing, privacy).

export function MarketingHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="flex items-center justify-between">
      <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">C</span>
        CoursePilot
      </Link>
      <nav aria-label="Account" className="flex items-center gap-2">
        <PublicThemeToggle />
        {signedIn ? (
          <Link href="/dashboard" className={buttonStyles.primary}>Open dashboard</Link>
        ) : (
          <>
            <Link href="/sign-in" className={buttonStyles.ghost}>Sign in</Link>
            <Link href="/sign-up" className={buttonStyles.primary}>Get started</Link>
          </>
        )}
      </nav>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="mx-auto w-full max-w-5xl border-t border-border px-6 py-6 text-sm text-muted-foreground">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
      </nav>
    </footer>
  );
}
