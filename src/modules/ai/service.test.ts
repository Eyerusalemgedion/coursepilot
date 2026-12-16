import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { AIRuntime } from "@/server/ai";
import { createScriptedProvider, type ScriptStep } from "@/server/ai/scripted";
import { AIProviderError, type AIRequestInput } from "@/server/ai/types";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { getAIStatus, getAIUsage, runAI, runConnectionCheck, setAIEnabled, setAIProvider, startOfLocalDay } from "./service";

// The AI service: every check runs before anything is sent, every request is
// logged without its content, and one student never sees or uses up another's.
beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const input: AIRequestInput = { system: "sys", messages: [{ role: "user", content: "my private note" }], maxOutputTokens: 100, effort: "low" };

function runtime(script: ScriptStep[] = [], o: Partial<AIRuntime["config"]> = {}) {
  const provider = createScriptedProvider(script);
  const rt: AIRuntime = {
    provider,
    config: { provider: "scripted", apiKey: null, model: "claude-sonnet-5-5", dailyLimit: 3, monthlyBudgetMicros: 1_000_000, ...o },
  };
  return { deps: { runtime: rt }, provider };
}

async function student(email: string, on = true) {
  const user = await createTestUser(email);
  if (on) await setAIEnabled(user.id, true);
  return user;
}

describe("runAI checks before sending", () => {
  it("sends nothing when AI isn't configured on the server", async () => {
    const a = await student("a@example.com");
    expect(await runAI(a.id, "CONNECTION_CHECK", input, { runtime: null })).toEqual({ ok: false, reason: "not_configured" });
    expect(await db.aIRequest.count()).toBe(0);
  });

  it("sends nothing while the student has AI off (the default)", async () => {
    const a = await student("a@example.com", false);
    const { deps, provider } = runtime();
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "off" });
    expect(provider.received).toHaveLength(0);
    expect(await db.aIRequest.count()).toBe(0);
  });

  it("stops at the daily limit, counting only this student's requests", async () => {
    const [a, b] = await Promise.all([student("a@example.com"), student("b@example.com")]);
    const { deps, provider } = runtime([], { dailyLimit: 2 });
    expect((await runAI(a.id, "CONNECTION_CHECK", input, deps)).ok).toBe(true);
    expect((await runAI(a.id, "CONNECTION_CHECK", input, deps)).ok).toBe(true);
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "daily_limit" });
    // Another student's limit is untouched.
    expect((await runAI(b.id, "CONNECTION_CHECK", input, deps)).ok).toBe(true);
    expect(provider.received).toHaveLength(3);
  });

  it("resets the daily limit at midnight in the student's time zone", async () => {
    const a = await student("a@example.com");
    await db.profile.update({ where: { userId: a.id }, data: { timezone: "Africa/Addis_Ababa" } });
    // 20:59 UTC on Dec 14 = 23:59 in Addis Ababa; 21:01 UTC = 00:01 on Dec 15.
    const before = new Date("2026-12-14T20:59:00Z");
    const after = new Date("2026-12-14T21:01:00Z");
    expect(startOfLocalDay(after, "Africa/Addis_Ababa").toISOString()).toBe("2026-12-14T21:00:00.000Z");
    const { deps } = runtime([], { dailyLimit: 1 });
    expect((await runAI(a.id, "CONNECTION_CHECK", input, { ...deps, now: () => before })).ok).toBe(true);
    expect((await runAI(a.id, "CONNECTION_CHECK", input, { ...deps, now: () => before })).ok).toBe(false);
    expect((await runAI(a.id, "CONNECTION_CHECK", input, { ...deps, now: () => after })).ok).toBe(true);
  });

  it("stops every student when the app's monthly budget would be passed", async () => {
    const [a, b] = await Promise.all([student("a@example.com"), student("b@example.com")]);
    // One reservation for this input is ~1,000 micro-dollars (100 output tokens x $10/M).
    const { deps, provider } = runtime([], { monthlyBudgetMicros: 1_500 });
    expect((await runAI(a.id, "CONNECTION_CHECK", input, deps)).ok).toBe(true);
    await db.aIRequest.updateMany({ data: { costMicros: 1_000 } });
    expect(await runAI(b.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "budget" });
    expect(provider.received).toHaveLength(1);
  });

  it("counts last month's spending only in last month", async () => {
    const a = await student("a@example.com");
    const { deps } = runtime([], { monthlyBudgetMicros: 1_500 });
    await db.aIRequest.create({
      data: { userId: a.id, feature: "CONNECTION_CHECK", provider: "scripted", model: "claude-sonnet-5-5", status: "SUCCEEDED", costMicros: 1_000_000, createdAt: new Date("2026-11-30T12:00:00Z") },
    });
    expect((await runAI(a.id, "CONNECTION_CHECK", input, { ...deps, now: () => new Date("2026-12-01T09:00:00Z") })).ok).toBe(true);
  });

  it("can't be raced past a limit by requests sent at the same moment", async () => {
    const a = await student("a@example.com");
    const { deps, provider } = runtime([], { dailyLimit: 2 });
    const results = await Promise.all(Array.from({ length: 6 }, () => runAI(a.id, "CONNECTION_CHECK", input, deps)));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect(provider.received).toHaveLength(2);
  });
});

describe("runAI logging", () => {
  it("logs tokens, model and cost, but never the content", async () => {
    const a = await student("a@example.com");
    const { deps } = runtime([{ text: "OK", usage: [{ model: "claude-sonnet-5-5", inputTokens: 1000, outputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0 }] }]);
    const result = await runAI(a.id, "CONNECTION_CHECK", input, deps);
    expect(result.ok && result.reply.text).toBe("OK");
    const row = await db.aIRequest.findFirstOrThrow();
    expect(row).toMatchObject({
      userId: a.id, status: "SUCCEEDED", model: "claude-sonnet-5-5", answeredBy: "claude-sonnet-5-5",
      inputTokens: 1000, outputTokens: 100, costMicros: 2 * 1000 + 10 * 100,
    });
    expect(JSON.stringify(row)).not.toContain("my private note");
    expect(JSON.stringify(row)).not.toContain("OK\"");
  });

  it("records a refusal and a cut-off answer as not answered", async () => {
    const a = await student("a@example.com");
    const { deps } = runtime([{ text: "", stopReason: "refusal" }, { text: "half", stopReason: "max_tokens" }]);
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "refused" });
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "truncated" });
    expect((await db.aIRequest.findMany({ orderBy: { createdAt: "asc" } })).map((r) => r.status)).toEqual(["REFUSED", "TRUNCATED"]);
  });

  it("records a provider failure with a short code and keeps the reserved cost", async () => {
    const a = await student("a@example.com");
    const { deps } = runtime([new AIProviderError("rate_limited", "429"), new AIProviderError("auth", "401")]);
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "busy" });
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "provider_error" });
    const rows = await db.aIRequest.findMany({ orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => [r.status, r.errorCode])).toEqual([["FAILED", "rate_limited"], ["FAILED", "auth"]]);
    expect(rows.every((r) => r.costMicros > 0)).toBe(true);
  });

  it("treats a request stuck in flight for 10 minutes as abandoned", async () => {
    const a = await student("a@example.com");
    await db.aIRequest.create({
      data: { userId: a.id, feature: "CONNECTION_CHECK", provider: "scripted", model: "m", costMicros: 5, createdAt: new Date(Date.now() - 11 * 60_000) },
    });
    const { deps } = runtime();
    await runAI(a.id, "CONNECTION_CHECK", input, deps);
    const stuck = await db.aIRequest.findFirstOrThrow({ where: { model: "m" } });
    expect([stuck.status, stuck.errorCode]).toEqual(["FAILED", "abandoned"]);
  });
});

describe("settings and usage are per student", () => {
  it("turns AI on and off for one student only", async () => {
    const [a, b] = await Promise.all([student("a@example.com", false), student("b@example.com", false)]);
    const { deps } = runtime();
    expect((await getAIStatus(a.id, deps)).enabled).toBe(false);
    await setAIEnabled(a.id, true);
    expect((await getAIStatus(a.id, deps)).enabled).toBe(true);
    expect((await getAIStatus(b.id, deps)).enabled).toBe(false);
    await setAIEnabled(a.id, false);
    expect((await getAIStatus(a.id, deps)).enabled).toBe(false);
  });

  it("keeps the first date when turned on twice", async () => {
    const a = await student("a@example.com", false);
    const first = await setAIEnabled(a.id, true, new Date("2026-12-01T00:00:00Z"));
    const second = await setAIEnabled(a.id, true, new Date("2026-12-10T00:00:00Z"));
    expect(second).toEqual(first);
  });

  it("shows a student only their own usage", async () => {
    const [a, b] = await Promise.all([student("a@example.com"), student("b@example.com")]);
    const { deps } = runtime();
    await runAI(a.id, "CONNECTION_CHECK", input, deps);
    await runAI(a.id, "CONNECTION_CHECK", input, deps);
    await runAI(b.id, "CONNECTION_CHECK", input, deps);
    const usageA = await getAIUsage(a.id);
    const usageB = await getAIUsage(b.id);
    expect([usageA.today, usageA.monthRequests, usageA.recent.length]).toEqual([2, 2, 2]);
    expect([usageB.today, usageB.monthRequests, usageB.recent.length]).toEqual([1, 1, 1]);
    const bIds = new Set((await db.aIRequest.findMany({ where: { userId: b.id } })).map((r) => r.id));
    expect(usageA.recent.some((r) => bIds.has(r.id))).toBe(false);
  });

  it("deletes a student's usage log with their account", async () => {
    const a = await student("a@example.com");
    await runAI(a.id, "CONNECTION_CHECK", input, runtime().deps);
    await db.user.delete({ where: { id: a.id } });
    expect(await db.aIRequest.count()).toBe(0);
  });

  it("Check AI reports the model, tokens and cost of the logged request", async () => {
    const a = await student("a@example.com");
    const result = await runConnectionCheck(a.id, runtime().deps);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.model).toBe("claude-sonnet-5-5");
      expect(result.tokens).toBeGreaterThan(0);
    }
  });
});

describe("choosing a provider (ADR-048)", () => {
  // Two fake runtimes that say they are Anthropic and Gemini; the replies are
  // scripted, so nothing leaves the machine.
  function providers() {
    const anthropic = createScriptedProvider([]);
    const gemini = createScriptedProvider([]);
    const make = (provider: "anthropic" | "gemini", p: typeof anthropic, model: string): AIRuntime => ({
      provider: p,
      config: { provider, apiKey: null, model, dailyLimit: 10, monthlyBudgetMicros: 1_000_000 },
    });
    const rts = { anthropic: make("anthropic", anthropic, "claude-sonnet-5-5"), gemini: make("gemini", gemini, "gemini-3.1-flash-lite") };
    const deps = {
      runtime: rts.anthropic, // the server's default
      pick: (choice: string | null) => (choice === "gemini" ? rts.gemini : choice === "anthropic" ? rts.anthropic : null),
      available: ["anthropic", "gemini"] as ("anthropic" | "gemini")[],
    };
    return { deps, anthropic, gemini };
  }

  it("uses the server's default until the student picks another provider", async () => {
    const a = await student("a@example.com", false);
    const { deps, anthropic, gemini } = providers();
    await setAIEnabled(a.id, true, new Date(), deps);
    const status = await getAIStatus(a.id, deps);
    expect([status.provider, status.model, status.chosen, status.enabled]).toEqual(["anthropic", "claude-sonnet-5-5", false, true]);
    expect(status.available).toEqual(["anthropic", "gemini"]);
    await runAI(a.id, "CONNECTION_CHECK", input, deps);
    expect([anthropic.received.length, gemini.received.length]).toEqual([1, 0]);
  });

  it("turns AI off when the student switches, so nothing goes to Gemini before they accept its terms", async () => {
    const a = await student("a@example.com", false);
    const { deps, gemini } = providers();
    await setAIEnabled(a.id, true, new Date(), deps);
    expect(await setAIProvider(a.id, "gemini", deps.available)).toEqual({ ok: true, changed: true });

    const off = await getAIStatus(a.id, deps);
    expect([off.provider, off.chosen, off.enabled]).toEqual(["gemini", true, false]);
    expect(await runAI(a.id, "CONNECTION_CHECK", input, deps)).toEqual({ ok: false, reason: "off" });
    expect(gemini.received).toHaveLength(0);

    await setAIEnabled(a.id, true, new Date(), deps);
    expect((await runAI(a.id, "CONNECTION_CHECK", input, deps)).ok).toBe(true);
    expect(gemini.received).toHaveLength(1);
    const logged = await db.aIRequest.findFirstOrThrow({ where: { userId: a.id } });
    expect(logged.model).toBe("gemini-3.1-flash-lite");
    expect((await db.profile.findUniqueOrThrow({ where: { userId: a.id } })).aiEnabledProvider).toBe("GEMINI");
  });

  it("keeps AI on when the student picks the provider they already use", async () => {
    const a = await student("a@example.com", false);
    const { deps } = providers();
    await setAIEnabled(a.id, true, new Date(), deps);
    expect(await setAIProvider(a.id, "anthropic", deps.available)).toEqual({ ok: true, changed: true });
    expect((await getAIStatus(a.id, deps)).enabled).toBe(false);
    await setAIEnabled(a.id, true, new Date(), deps);
    expect(await setAIProvider(a.id, "anthropic", deps.available)).toEqual({ ok: true, changed: false });
    expect((await getAIStatus(a.id, deps)).enabled).toBe(true);
  });

  it("refuses a provider this server doesn't offer", async () => {
    const a = await student("a@example.com", false);
    expect(await setAIProvider(a.id, "gemini", ["anthropic"])).toEqual({ ok: false, changed: false });
    expect((await db.profile.findUnique({ where: { userId: a.id } }))?.aiProvider ?? null).toBeNull();
  });

  it("treats AI as off when the server's default moved to a provider the student never accepted", async () => {
    const a = await student("a@example.com", false);
    const { deps, gemini } = providers();
    await setAIEnabled(a.id, true, new Date(), deps); // accepted Anthropic
    const moved = { ...deps, runtime: deps.pick("gemini") };
    const status = await getAIStatus(a.id, moved);
    expect([status.provider, status.enabled, status.providerChanged]).toEqual(["gemini", false, true]);
    expect(await runAI(a.id, "CONNECTION_CHECK", input, moved)).toEqual({ ok: false, reason: "off" });
    expect(gemini.received).toHaveLength(0);
  });

  it("changes only the student's own choice", async () => {
    const [a, b] = await Promise.all([student("a@example.com", false), student("b@example.com", false)]);
    const { deps } = providers();
    await setAIEnabled(b.id, true, new Date(), deps);
    await setAIProvider(a.id, "gemini", deps.available);
    const [sa, sb] = await Promise.all([getAIStatus(a.id, deps), getAIStatus(b.id, deps)]);
    expect([sa.provider, sb.provider]).toEqual(["gemini", "anthropic"]);
    expect(sb.enabled).toBe(true);
  });
});
