import type { Metadata } from "next";
import Link from "next/link";
import { AI_COMMON_POINTS, AI_PROVIDER_DISCLOSURES, DATA_PROMISES, DATA_WE_COLLECT } from "@/lib/privacy";
import { getCurrentUser } from "@/server/session";
import { MarketingFooter, MarketingHeader } from "../marketing-chrome";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What CoursePilot stores about you, why, and what you can do about it.",
};

export default async function PrivacyPage() {
  const user = await getCurrentUser();
  return (
    <>
      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">
        <MarketingHeader signedIn={Boolean(user)} />
        <article className="mx-auto mt-12 w-full max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
          <p className="mt-3 text-muted-foreground">
            This page says, in plain words, what CoursePilot stores about you and why. It is a first draft written by the developer while
            the app is in early development. It isn&apos;t legal advice and will be reviewed before a public launch.
          </p>

          <h2 className="mt-10 text-xl font-semibold">What we store and why</h2>
          <div className="mt-4 space-y-6">
            {DATA_WE_COLLECT.map((d) => (
              <section key={d.what} aria-label={d.what}>
                <h3 className="font-semibold">{d.what}</h3>
                <p className="mt-1 text-muted-foreground">
                  <span className="font-medium text-foreground">Why: </span>
                  {d.why}
                </p>
                <p className="mt-1 text-muted-foreground">{d.detail}</p>
              </section>
            ))}
          </div>

          <h2 className="mt-10 text-xl font-semibold">What we promise</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground">
            {DATA_PROMISES.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>

          <h2 id="ai" className="mt-10 text-xl font-semibold">AI</h2>
          <p className="mt-4 text-muted-foreground">
            If you turn AI on, requests go to the provider shown in Settings: Anthropic (Claude), or Google (Gemini) where this server offers it.
            Settings always shows which one is active, and switching provider turns AI off until you turn it on again. For every provider:
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground">
            {AI_COMMON_POINTS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {Object.entries(AI_PROVIDER_DISCLOSURES).map(([key, d]) => (
            <section key={key} aria-labelledby={`ai-${key}`}>
              <h3 id={`ai-${key}`} className="mt-6 font-semibold">{d.provider}</h3>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-muted-foreground">
                {d.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <ul className="mt-3 space-y-1 text-sm">
                {d.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="font-medium text-primary underline-offset-4 hover:underline">{l.label}</a>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <h2 className="mt-10 text-xl font-semibold">Your control</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground">
            <li>You can edit or delete anything you added, at any time.</li>
            <li>You can disconnect Telegram, calendar links and Google Classroom in Settings; their stored credentials are removed.</li>
            <li>You can turn AI on or off in Settings at any time, and see every AI request made for you there.</li>
            <li>
              Downloading all your data and deleting your whole account from Settings are planned but not built yet. Deleting your account
              will delete everything you added.
            </li>
          </ul>

          <h2 className="mt-10 text-xl font-semibold">Where it is stored</h2>
          <p className="mt-4 text-muted-foreground">
            CoursePilot is not publicly hosted yet. When it is, this section will name the hosting and database providers and the region
            your data is kept in.
          </p>

          <p className="mt-10 text-sm text-muted-foreground">
            {user ? (
              <Link href="/dashboard" className="font-medium text-primary underline-offset-4 hover:underline">Back to your dashboard</Link>
            ) : (
              <Link href="/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">Create your free account</Link>
            )}
          </p>
        </article>
      </main>
      <MarketingFooter />
    </>
  );
}
