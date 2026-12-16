import "server-only";
import { db } from "@/server/db";
import { aiRuntime, type AIRuntime } from "@/server/ai";
import { availableAIProviders, type AIProviderName } from "@/server/env";
import { estimateCostMicros } from "@/server/ai/pricing";
import { AIProviderError, messageText, type AIReply, type AIRequestInput } from "@/server/ai/types";
import type { AIFeature, AIProviderChoice } from "@/generated/prisma/client";
import { todayDateOnly, toDateOnlyValue, zonedDateTimeToUtc } from "@/lib/dates";
import type { AIBlockReason } from "./schema";

// The AI service (ADR-042). Every AI feature calls runAI(); nothing else talks
// to a provider. Before anything is sent it checks, in order:
//   1. AI is configured on this server,
//   2. this student turned AI on in Settings,
//   3. the student is under today's request limit,
//   4. the whole app is under this month's budget.
// Then it logs the request (without its content), sends it, and records the
// tokens and estimated cost. The userId always comes from the session.

// `runtime` is the server default; `pick` (set outside tests) chooses the runtime for the student's own provider choice (ADR-048).
export type AIDeps = {
  runtime: AIRuntime | null;
  now?: () => Date;
  // The runtime for a student's chosen provider (ADR-048); without it every student gets `runtime`.
  pick?: (choice: AIProviderName | null) => AIRuntime | null;
  // Providers this server offers; tests pass their own.
  available?: AIProviderName[];
};

const defaultDeps = (): AIDeps => ({ runtime: aiRuntime(), pick: (choice) => aiRuntime(choice), available: availableAIProviders() });

// A request still PENDING after this long is treated as abandoned (e.g. the
// server restarted mid-request). It keeps its reserved cost, to be safe.
const ABANDONED_AFTER_MS = 10 * 60_000;

export type RunAIResult =
  | { ok: true; reply: AIReply; requestId: string }
  | { ok: false; reason: AIBlockReason };

export function startOfMonthUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function startOfLocalDay(now: Date, timeZone: string): Date {
  return zonedDateTimeToUtc(`${toDateOnlyValue(todayDateOnly(now, timeZone))}T00:00`, timeZone) ?? now;
}

/**
 * The most a request could cost, reserved before sending so that requests
 * running at the same time can't overshoot the budget together. Input tokens
 * are estimated at one per 3 characters (high for English, about right for
 * Amharic); output at the full limit.
 */
export function reserveCostMicros(model: string, input: AIRequestInput): number {
  const chars = input.system.length + input.messages.reduce((n, m) => n + messageText(m).length, 0);
  return estimateCostMicros([
    { model, inputTokens: Math.ceil(chars / 3), outputTokens: input.maxOutputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 },
  ]);
}

async function profileFor(userId: string) {
  return db.profile.upsert({ where: { userId }, update: {}, create: { userId }, select: { aiEnabledAt: true, timezone: true, aiProvider: true, aiEnabledProvider: true } });
}

export async function runAI(
  userId: string,
  feature: AIFeature,
  input: AIRequestInput,
  deps: AIDeps = defaultDeps(),
): Promise<RunAIResult> {
  if (!deps.runtime) return { ok: false, reason: "not_configured" };
  const now = deps.now?.() ?? new Date();
  const profile = await profileFor(userId);
  const runtime = runtimeFor(profile, deps)!;
  // On only for the provider whose disclosure the student accepted (ADR-048).
  if (!isEnabledFor(profile, runtime)) return { ok: false, reason: "off" };

  const { config, provider } = runtime;
  const reserved = reserveCostMicros(config.model, input);
  const dayStart = startOfLocalDay(now, profile.timezone);
  const monthStart = startOfMonthUtc(now);

  // Checks and the PENDING row are written under one lock, so two requests
  // at the same moment can't both slip under a limit.
  const reservation = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('coursepilot_ai_budget'))`;
    await tx.aIRequest.updateMany({
      where: { status: "PENDING", createdAt: { lt: new Date(now.getTime() - ABANDONED_AFTER_MS) } },
      data: { status: "FAILED", errorCode: "abandoned", finishedAt: now },
    });
    const today = await tx.aIRequest.count({ where: { userId, createdAt: { gte: dayStart } } });
    if (today >= config.dailyLimit) return { ok: false as const, reason: "daily_limit" as const };
    const month = await tx.aIRequest.aggregate({ where: { createdAt: { gte: monthStart } }, _sum: { costMicros: true } });
    if ((month._sum.costMicros ?? 0) + reserved > config.monthlyBudgetMicros) return { ok: false as const, reason: "budget" as const };
    const row = await tx.aIRequest.create({
      data: { userId, feature, provider: provider.name, model: config.model, costMicros: reserved, createdAt: now },
      select: { id: true },
    });
    return { ok: true as const, id: row.id };
  });
  if (!reservation.ok) return reservation;

  const started = Date.now();
  try {
    const reply = await provider.generate(config.model, input);
    const tokens = reply.usage.reduce(
      (t, p) => ({
        inputTokens: t.inputTokens + p.inputTokens,
        outputTokens: t.outputTokens + p.outputTokens,
        cacheReadTokens: t.cacheReadTokens + p.cacheReadTokens,
        cacheWriteTokens: t.cacheWriteTokens + p.cacheWriteTokens,
      }),
      { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    );
    const status = reply.stopReason === "refusal" ? "REFUSED" : reply.stopReason === "max_tokens" ? "TRUNCATED" : "SUCCEEDED";
    await db.aIRequest.update({
      where: { id: reservation.id },
      data: {
        ...tokens,
        status,
        answeredBy: reply.model,
        costMicros: estimateCostMicros(reply.usage),
        durationMs: Date.now() - started,
        finishedAt: new Date(),
      },
    });
    if (status === "REFUSED") return { ok: false, reason: "refused" };
    if (status === "TRUNCATED") return { ok: false, reason: "truncated" };
    return { ok: true, reply, requestId: reservation.id };
  } catch (error) {
    const code = error instanceof AIProviderError ? error.code : "unknown";
    if (!(error instanceof AIProviderError)) console.error("AI request failed", error);
    // A failed request may still have been billed in part; keep the reserved
    // cost rather than guess zero.
    await db.aIRequest.update({
      where: { id: reservation.id },
      data: { status: "FAILED", errorCode: code, durationMs: Date.now() - started, finishedAt: new Date() },
    });
    return { ok: false, reason: code === "rate_limited" || code === "overloaded" ? "busy" : "provider_error" };
  }
}

// ---------------------------------------------------------------------------
// Settings

export type AIStatus = {
  configured: boolean;
  scripted: boolean;
  /** The provider this student's requests go to, and its model. */
  provider: AIProviderName | null;
  model: string | null;
  /** Providers this server has a key for (the student can pick one). */
  available: AIProviderName[];
  /** True when the student picked it; false when it is the server's default. */
  chosen: boolean;
  enabled: boolean;
  providerChanged: boolean;
  enabledAt: Date | null;
  dailyLimit: number | null;
};

const choiceName = (c: AIProviderChoice | null): AIProviderName | null => (c === "ANTHROPIC" ? "anthropic" : c === "GEMINI" ? "gemini" : null);
const choiceOf = (p: AIProviderName): AIProviderChoice | null => (p === "anthropic" ? "ANTHROPIC" : p === "gemini" ? "GEMINI" : null);

type ProfileAI = { aiEnabledAt: Date | null; aiProvider: AIProviderChoice | null; aiEnabledProvider: AIProviderChoice | null };

/** The runtime this student's requests go to: their choice if offered, else the server default. */
function runtimeFor(profile: ProfileAI, deps: AIDeps): AIRuntime | null {
  if (!deps.runtime) return null;
  return (deps.pick ? deps.pick(choiceName(profile.aiProvider)) : null) ?? deps.runtime;
}

/**
 * AI counts as on only for the provider the student accepted. Turned on before
 * Gemini existed (no provider stored) means Anthropic. Scripted replies send
 * nothing anywhere, so any acceptance covers them.
 */
function isEnabledFor(profile: ProfileAI, runtime: AIRuntime | null): boolean {
  if (!profile.aiEnabledAt || !runtime) return false;
  if (runtime.config.provider === "scripted") return true;
  return (profile.aiEnabledProvider ?? "ANTHROPIC") === choiceOf(runtime.config.provider);
}

export async function getAIStatus(userId: string, deps: AIDeps = defaultDeps()): Promise<AIStatus> {
  const profile = await profileFor(userId);
  const choice = choiceName(profile.aiProvider);
  const runtime = runtimeFor(profile, deps);
  const config = runtime?.config ?? null;
  return {
    configured: config !== null,
    scripted: config?.provider === "scripted",
    provider: config?.provider ?? null,
    model: config?.model ?? null,
    available: deps.available ?? (config ? [config.provider] : []),
    chosen: choice !== null && choice === config?.provider,
    enabled: isEnabledFor(profile, runtime),
    enabledAt: isEnabledFor(profile, runtime) ? profile.aiEnabledAt : null,
    // On for an earlier provider: the server's default changed since the student accepted it.
    providerChanged: profile.aiEnabledAt !== null && runtime !== null && !isEnabledFor(profile, runtime),
    dailyLimit: config?.dailyLimit ?? null,
  };
}

/**
 * The student's provider choice (ADR-048). Only a provider this server has a
 * key for is accepted. A change turns AI off: each provider handles data
 * differently, so the student reads its disclosure and turns AI on again.
 */
export async function setAIProvider(userId: string, provider: "anthropic" | "gemini", available: AIProviderName[] = availableAIProviders()): Promise<{ ok: boolean; changed: boolean }> {
  if (!available.includes(provider)) return { ok: false, changed: false };
  const profile = await profileFor(userId);
  const next: AIProviderChoice = provider === "anthropic" ? "ANTHROPIC" : "GEMINI";
  if (profile.aiProvider === next) return { ok: true, changed: false };
  await db.profile.update({ where: { userId }, data: { aiProvider: next, aiEnabledAt: null, aiEnabledProvider: null } });
  return { ok: true, changed: true };
}

/** Turns AI on or off for this student only. Turning it on twice keeps the first date. */
export async function setAIEnabled(userId: string, enabled: boolean, now = new Date(), deps: AIDeps = defaultDeps()) {
  const profile = await profileFor(userId);
  if (!enabled) {
    await db.profile.update({ where: { userId }, data: { aiEnabledAt: null, aiEnabledProvider: null } });
    return null;
  }
  // Records which provider's disclosure the student accepted.
  const runtime = runtimeFor(profile, deps);
  // Turning on twice keeps the first date, unless it was for another provider.
  const keep = profile.aiEnabledAt !== null && (!runtime || isEnabledFor(profile, runtime));
  const aiEnabledAt = keep ? profile.aiEnabledAt! : now;
  const provider = runtime ? (choiceOf(runtime.config.provider) ?? profile.aiEnabledProvider) : profile.aiEnabledProvider;
  await db.profile.update({ where: { userId }, data: { aiEnabledAt, aiEnabledProvider: provider } });
  return aiEnabledAt;
}

export type AIUsageSummary = {
  today: number;
  monthRequests: number;
  monthCostMicros: number;
  monthTokens: number;
  recent: { id: string; feature: AIFeature; status: string; model: string; answeredBy: string | null; tokens: number; costMicros: number; createdAt: Date }[];
};

/** This student's own AI use. Never includes other students' rows. */
export async function getAIUsage(userId: string, now = new Date()): Promise<AIUsageSummary> {
  const profile = await profileFor(userId);
  const [today, month, recent] = await Promise.all([
    db.aIRequest.count({ where: { userId, createdAt: { gte: startOfLocalDay(now, profile.timezone) } } }),
    db.aIRequest.aggregate({
      where: { userId, createdAt: { gte: startOfMonthUtc(now) } },
      _count: true,
      _sum: { costMicros: true, inputTokens: true, outputTokens: true },
    }),
    db.aIRequest.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return {
    today,
    monthRequests: month._count,
    monthCostMicros: month._sum.costMicros ?? 0,
    monthTokens: (month._sum.inputTokens ?? 0) + (month._sum.outputTokens ?? 0),
    recent: recent.map((r) => ({
      id: r.id,
      feature: r.feature,
      status: r.status,
      model: r.model,
      answeredBy: r.answeredBy,
      tokens: r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens,
      costMicros: r.costMicros,
      createdAt: r.createdAt,
    })),
  };
}

// ---------------------------------------------------------------------------
// "Check AI" in Settings: the smallest real request, so the owner can see the
// key, the model, the limits and the usage log working end to end.

export const CONNECTION_CHECK_INPUT: AIRequestInput = {
  system: "You are checking that a connection works. Reply with exactly: OK",
  messages: [{ role: "user", content: "Connection check." }],
  maxOutputTokens: 200,
  effort: "low",
};

export async function runConnectionCheck(userId: string, deps: AIDeps = defaultDeps()) {
  const result = await runAI(userId, "CONNECTION_CHECK", CONNECTION_CHECK_INPUT, deps);
  if (!result.ok) return result;
  const row = await db.aIRequest.findFirstOrThrow({ where: { id: result.requestId, userId } });
  return { ok: true as const, model: row.answeredBy ?? row.model, tokens: row.inputTokens + row.outputTokens, costMicros: row.costMicros };
}
