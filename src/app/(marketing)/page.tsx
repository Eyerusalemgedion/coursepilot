import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import { PublicThemeToggle } from "@/components/theme/public-theme-toggle";
import { getCurrentUser } from "@/server/session";

const PILLARS = [
  ["Academic and independent learning", "Keep courses and deadlines next to the things you learn on your own."],
  ["A record that lasts", "A timeline and topic history of what you studied, practiced and still find confusing."],
  ["AI that asks first", "Summaries and suggestions that cite your own records, and never change data without approval."],
] as const;

export default async function LandingPage() {
  const user = await getCurrentUser();
  return (
    <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-lg font-semibold">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">C</span>
          CoursePilot
        </span>
        <nav aria-label="Account" className="flex items-center gap-2">
          <PublicThemeToggle />
          {user ? (
            <Link href="/dashboard" className={buttonStyles.primary}>Open dashboard</Link>
          ) : (
            <>
              <Link href="/sign-in" className={buttonStyles.ghost}>Sign in</Link>
              <Link href="/sign-up" className={buttonStyles.primary}>Get started</Link>
            </>
          )}
        </nav>
      </header>

      <section className="py-20 text-center sm:py-28">
        <h1 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Your learning, organized. Your progress, remembered.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
          CoursePilot is a personal learning management system for students and lifelong learners.
        </p>
        <div className="mt-8 flex justify-center">
          <Link href={user ? "/dashboard" : "/sign-up"} className={`${buttonStyles.primary} px-6 py-3 text-base`}>
            {user ? "Go to your dashboard" : "Create your free account"}
          </Link>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Early development: some features are still being built.</p>
      </section>

      <section aria-label="What CoursePilot does" className="grid gap-4 sm:grid-cols-3">
        {PILLARS.map(([title, text]) => (
          <div key={title} className="rounded-xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
