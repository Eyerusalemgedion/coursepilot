import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import { PUBLIC_FEATURES } from "@/lib/navigation";
import { DATA_PROMISES, DATA_WE_COLLECT } from "@/lib/privacy";
import { getCurrentUser } from "@/server/session";
import { MarketingFooter, MarketingHeader } from "./marketing-chrome";

const PILLARS = [
  ["Academic and independent learning", "Keep courses and deadlines next to the things you learn on your own."],
  ["A record that lasts", "A timeline and topic history of what you studied, practiced and still find confusing."],
  ["AI that asks first", "Suggestions that show where they came from, and never change your records without your approval."],
] as const;

const AI_POINTS = [
  ["What it does today", "AI is off until you turn it on in Settings, and then only runs when you press an AI button. It summarizes Library items with quotes from their text, suggests topics and topic links that you accept or dismiss, and answers questions from your own records with links to them. The Inbox still sorts announcements with plain rules and always shows why."],
  ["Who runs it", "Anthropic's Claude, which doesn't train on what CoursePilot sends, or Google's Gemini where a server offers it. Gemini's free tier may use what is sent to improve Google's products, so the privacy page says to use it only with test content. You see which one is active before you turn AI on."],
  ["Rules it will follow", "It proposes and you approve. Anything it writes is labelled. It never invents grades, deadlines or courses, and it says so when it couldn't read something."],
] as const;

export default async function LandingPage() {
  const user = await getCurrentUser();
  return (
    <>
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">
        <MarketingHeader signedIn={Boolean(user)} />

        <section className="py-20 text-center sm:py-28">
          <h1 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Your learning, organized. Your progress, remembered.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
            CoursePilot keeps your courses, deadlines, university announcements and the things you learn on your own in one calm place.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={user ? "/dashboard" : "/sign-up"} className={`${buttonStyles.primary} px-6 py-3 text-base`}>
              {user ? "Go to your dashboard" : "Create your free account"}
            </Link>
            {!user && (
              <a href="#features" className={`${buttonStyles.secondary} px-6 py-3 text-base`}>
                See what it does
              </a>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Early development: some features are still being built, and they&apos;re marked below.
          </p>
        </section>

        <section aria-label="What CoursePilot does" className="grid gap-4 sm:grid-cols-3">
          {PILLARS.map(([title, text]) => (
            <div key={title} className="rounded-xl border border-border bg-surface p-5">
              <h2 className="text-sm font-semibold">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>

        <section id="features" aria-labelledby="features-heading" className="mt-20 scroll-mt-8">
          <h2 id="features-heading" className="text-2xl font-semibold tracking-tight">What you can use</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Sign up and start with whatever helps most. You don&apos;t have to fill anything in first.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {PUBLIC_FEATURES.map((f) => (
              <li key={f.slug} className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface p-4">
                <div>
                  <h3 className="text-sm font-semibold">{f.label}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{f.summary}</p>
                </div>
                <span
                  className={
                    f.status === "available"
                      ? "shrink-0 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success"
                      : "shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                  }
                >
                  {f.status === "available" ? "Available" : "Coming soon"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">
            The Inbox collects announcements you paste in or forward to the CoursePilot Telegram bot, events from a Moodle calendar link, and
            posts from Google Classroom courses you connect. It only reads sources you add yourself.
          </p>
        </section>

        <section aria-labelledby="ai-heading" className="mt-20">
          <h2 id="ai-heading" className="text-2xl font-semibold tracking-tight">How the AI works</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            CoursePilot is built so that you stay in charge of your records.
          </p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-3">
            {AI_POINTS.map(([title, text]) => (
              <div key={title} className="rounded-xl border border-border bg-surface p-5">
                <dt className="text-sm font-semibold">{title}</dt>
                <dd className="mt-2 text-sm text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="data-heading" className="mt-20">
          <h2 id="data-heading" className="text-2xl font-semibold tracking-tight">What we collect and why</h2>
          <div className="mt-6 overflow-hidden rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Data CoursePilot stores and the reason for each</caption>
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">What</th>
                  <th scope="col" className="px-4 py-2 font-medium">Why</th>
                </tr>
              </thead>
              <tbody>
                {DATA_WE_COLLECT.map((d) => (
                  <tr key={d.what} className="border-t border-border align-top">
                    <th scope="row" className="px-4 py-3 font-medium">{d.what}</th>
                    <td className="px-4 py-3 text-muted-foreground">{d.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 space-y-1 text-sm text-muted-foreground">
            {DATA_PROMISES.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm">
            <Link href="/privacy" className="font-medium text-primary underline-offset-4 hover:underline">
              Read the full privacy details
            </Link>
          </p>
        </section>

        {!user && (
          <section aria-labelledby="start-heading" className="mt-20 rounded-xl border border-border bg-surface p-8 text-center">
            <h2 id="start-heading" className="text-xl font-semibold">Start with one course</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Add a course and its next deadline. You can describe the rest of your studies later, or never.
            </p>
            <Link href="/sign-up" className={`${buttonStyles.primary} mt-6`}>
              Create your free account
            </Link>
          </section>
        )}
      </main>
      <MarketingFooter />
    </>
  );
}
