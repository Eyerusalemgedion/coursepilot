"use client";

import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action-result";
import { AI_COMMON_POINTS, AI_PROVIDER_DISCLOSURES } from "@/lib/privacy";
import { checkAIAction, setAIEnabledAction, setAIProviderAction, type CheckAIState } from "./actions";
import { AI_PROVIDER_LABELS } from "./schema";

export type AIUsageRow = { id: string; when: string; feature: string; status: string; model: string; tokens: number; cost: string };

type Props = {
  configured: boolean;
  scripted: boolean;
  model: string | null;
  provider: string | null;
  available: string[];
  chosen: boolean;
  providerChanged: boolean;
  enabled: boolean;
  enabledSince: string | null;
  dailyLimit: number | null;
  usage: { today: number; monthRequests: number; monthCost: string; monthTokens: number; recent: AIUsageRow[] };
};

const FEATURE_LABELS: Record<string, string> = { CONNECTION_CHECK: "Check AI", RESOURCE_SUMMARY: "Library summary", TOPIC_SUGGESTION: "Suggest topics", TOPIC_MATCH: "Matching topics", ASSISTANT: "Assistant" };
const STATUS_LABELS: Record<string, string> = {
  PENDING: "Running",
  SUCCEEDED: "Answered",
  REFUSED: "Declined",
  TRUNCATED: "Cut off",
  FAILED: "Failed",
};

// Settings > AI (ADR-042): the on/off switch with what it means, a check
// that the setup works, and the student's own usage. Shows only real states:
// not set up on this server, off, or on.
export function AISettingsCard({ configured, scripted, model, provider, available, chosen, providerChanged, enabled, enabledSince, dailyLimit, usage }: Props) {
  const [toggleState, toggle, toggling] = useActionState<ActionResult | undefined, FormData>(setAIEnabledAction, undefined);
  const [checkState, check, checking] = useActionState<CheckAIState, FormData>(() => checkAIAction(), undefined);
  const [providerState, chooseProvider, choosing] = useActionState<ActionResult<string> | undefined, FormData>(setAIProviderAction, undefined);
  const disclosure = provider === "anthropic" || provider === "gemini" ? AI_PROVIDER_DISCLOSURES[provider] : null;
  const realProviders = available.filter((p) => p === "anthropic" || p === "gemini");

  return (
    <section aria-labelledby="ai-heading" className="space-y-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="space-y-1">
          <h2 id="ai-heading" className="text-sm font-semibold">AI</h2>
          <p className="text-sm text-muted-foreground">
            {!configured ? (
              <>AI isn&rsquo;t set up on this CoursePilot server, so nothing is ever sent to an AI service.</>
            ) : enabled ? (
              <>
                <span className="font-medium text-success">On</span> since {enabledSince}. AI runs only when you press an AI button.
              </>
            ) : (
              <>
                <span className="font-medium text-foreground">Off.</span> Nothing of yours is sent to an AI service.
              </>
            )}
          </p>
          {configured && scripted && (
            <p className="text-sm text-warning">Test mode: replies are scripted on this server and nothing is sent to an AI provider.</p>
          )}
          {configured && provider && (
            <p className="text-sm">
              Provider: <span className="font-medium">{AI_PROVIDER_LABELS[provider] ?? provider}</span>
              {model && <span className="text-muted-foreground"> · model {model}</span>}
              <span className="text-muted-foreground"> · {chosen ? "your choice" : "this server's default"}</span>
            </p>
          )}
          {providerChanged && (
            <p className="text-sm text-warning">
              This server&rsquo;s AI provider changed since you turned AI on, so AI is off until you read what the new provider does with your data and turn it on again.
            </p>
          )}
        </div>
      </div>

      {configured && (
        <>
          {realProviders.length > 1 && (
            <form action={chooseProvider} className="space-y-2">
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">AI provider</legend>
                <p className="text-sm text-muted-foreground">This server has keys for more than one provider. Switching turns AI off until you turn it on again for the new one.</p>
                {realProviders.map((p) => (
                  <label key={p} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="provider" value={p} defaultChecked={p === provider} className="size-4 accent-primary" />
                    {AI_PROVIDER_LABELS[p]}
                  </label>
                ))}
              </fieldset>
              <button type="submit" disabled={choosing} className={buttonStyles.secondary}>
                {choosing ? "Saving…" : "Use this provider"}
              </button>
              <div aria-live="polite">{providerState && <FormAlert tone={providerState.ok ? "success" : "error"}>{providerState.ok ? providerState.data : providerState.error}</FormAlert>}</div>
            </form>
          )}

          <div className="space-y-2 rounded-lg bg-surface-muted p-3 text-sm">
            <p className="font-medium">When AI is on, requests go to {disclosure?.provider ?? "no provider (test mode)"}:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {[...AI_COMMON_POINTS, ...(disclosure?.points ?? [])].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p>
              <a href="/privacy#ai" className="font-medium text-primary underline-offset-4 hover:underline">More in the privacy page</a>
            </p>
          </div>

          {toggleState && !toggleState.ok && <FormAlert tone="error">{toggleState.error}</FormAlert>}
          <form action={toggle}>
            <input type="hidden" name="ai" value={enabled ? "off" : "on"} />
            <button type="submit" disabled={toggling} className={enabled ? buttonStyles.secondary : buttonStyles.primary}>
              {toggling ? "Saving…" : enabled ? "Turn AI off" : "Turn AI on"}
            </button>
          </form>

          {enabled && (
            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Check that AI works</h3>
              <p className="text-sm text-muted-foreground">
                Sends one tiny request ({model}) and shows what it used. It counts toward your daily limit.
              </p>
              {checkState && <FormAlert tone={checkState.ok ? "success" : "error"}>{checkState.ok ? checkState.data : checkState.error}</FormAlert>}
              <form action={check}>
                <button type="submit" disabled={checking} className={buttonStyles.secondary}>
                  {checking ? "Checking…" : "Check AI"}
                </button>
              </form>
            </div>
          )}

          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Your AI use</h3>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Today</dt>
                <dd className="font-medium tabular-nums">{usage.today} of {dailyLimit} requests</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">This month</dt>
                <dd className="font-medium tabular-nums">{usage.monthRequests} {usage.monthRequests === 1 ? "request" : "requests"}, {usage.monthTokens.toLocaleString("en-US")} tokens</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Estimated cost this month</dt>
                <dd className="font-medium tabular-nums">{usage.monthCost}</dd>
              </div>
            </dl>
            {usage.recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No AI requests yet.</p>
            ) : (
              // Focusable so keyboard users can scroll it sideways on a phone (WCAG 2.1.1).
              <div className="overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-ring" tabIndex={0} role="region" aria-label="Recent AI requests">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Your last {usage.recent.length} AI requests</caption>
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-1 pr-3 font-medium">When</th>
                      <th scope="col" className="py-1 pr-3 font-medium">Feature</th>
                      <th scope="col" className="py-1 pr-3 font-medium">Result</th>
                      <th scope="col" className="py-1 pr-3 font-medium">Model</th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">Tokens</th>
                      <th scope="col" className="py-1 text-right font-medium">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.recent.map((r) => (
                      <tr key={r.id} className="border-t border-border">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{r.when}</td>
                        <td className="py-1.5 pr-3">{FEATURE_LABELS[r.feature] ?? r.feature}</td>
                        <td className="py-1.5 pr-3">{STATUS_LABELS[r.status] ?? r.status}</td>
                        <td className="py-1.5 pr-3 whitespace-nowrap">{r.model}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{r.tokens.toLocaleString("en-US")}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.cost}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Costs are estimates from the providers&rsquo; public paid prices, also on a free tier (where the provider charges nothing), so the monthly limit still works. Only the request details are kept, never what was sent or answered.</p>
          </div>
        </>
      )}
    </section>
  );
}
