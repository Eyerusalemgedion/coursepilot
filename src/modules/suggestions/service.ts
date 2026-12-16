import "server-only";
import type { Prisma, SuggestedActionKind } from "@/generated/prisma/client";
import { addActivityTopic, removeActivityTopic } from "@/modules/journal/service";
import { addTopic } from "@/modules/learning/topics";
import { linkResource, unlinkResource } from "@/modules/library/service";
import { db } from "@/server/db";
import { INBOX_KINDS } from "@/lib/inbox/suggest";
import {
  type AcceptFailure,
  type AIKind,
  AI_KINDS,
  PAYLOAD_SCHEMAS,
  PROPOSED_BY_AI,
  ProposalSchema,
  riskOf,
} from "./schema";

// One place for suggestions from rules and AI (A3, ADR-044).
//
// The flow is always: propose -> (student accepts | auto-run for LOW risk) ->
// execute through the normal services. Three things keep it safe:
//   1. Only `proposeSuggestions` creates AI suggestions, and it accepts only
//      the kinds in ProposalSchema, each re-checked to point at the student's
//      own records.
//   2. Executing runs the same services as the student's own forms
//      (addTopic, linkResource, addActivityTopic), with the student's ID, so
//      their ownership checks run again at that moment.
//   3. Nothing runs without the student pressing Accept, except a LOW-risk
//      link addition when the student picked "Auto for low-risk" and AI is on;
//      that one is listed under "Done by AI" with Undo.
// Every query filters by `userId`.

/** Where a suggestion came from: the page it was made on, or the assistant answer (A5) that proposed it. */
export type ProposeSource = { resourceId?: string; learningSpaceId?: string; courseId?: string; aiMessageId?: string };
export type ProposeResult = { created: number; autoRun: number; skipped: number };

type Tx = Prisma.TransactionClient;

async function ownsAll(tx: Tx, userId: string, ids: { resources?: string[]; topics?: string[]; activities?: string[]; spaces?: string[]; courses?: string[] }) {
  const check = async (n: number, count: Promise<number>) => n === 0 || (await count) === n;
  const uniq = (a: string[] = []) => [...new Set(a)];
  const r = uniq(ids.resources), t = uniq(ids.topics), a = uniq(ids.activities), s = uniq(ids.spaces), c = uniq(ids.courses);
  return (
    (await check(r.length, tx.resource.count({ where: { id: { in: r }, userId } }))) &&
    (await check(t.length, tx.topic.count({ where: { id: { in: t }, userId } }))) &&
    (await check(a.length, tx.learningActivity.count({ where: { id: { in: a }, userId } }))) &&
    (await check(s.length, tx.learningSpace.count({ where: { id: { in: s }, userId } }))) &&
    (await check(c.length, tx.course.count({ where: { id: { in: c }, userId } })))
  );
}

/** True when the proposal would change nothing (already linked, topic exists) or is already pending. */
async function alreadyThere(tx: Tx, userId: string, p: ReturnType<typeof ProposalSchema.parse>) {
  if (p.kind === "LINK_RESOURCE_TOPIC") {
    if (await tx.resourceLink.count({ where: { userId, resourceId: p.payload.resourceId, topicId: p.payload.topicId } })) return true;
  } else if (p.kind === "LINK_ACTIVITY_TOPIC") {
    if (await tx.activityTopic.count({ where: { userId, activityId: p.payload.activityId, topicId: p.payload.topicId } })) return true;
  } else {
    const owner = p.payload.scope.kind === "space" ? { learningSpaceId: p.payload.scope.id } : { courseId: p.payload.scope.id };
    if (await tx.topic.count({ where: { userId, ...owner, name: { equals: p.payload.name, mode: "insensitive" } } })) return true;
  }
  const pending = await tx.suggestedAction.findMany({ where: { userId, kind: p.kind, status: "PROPOSED" }, select: { payload: true } });
  return pending.some((row) => samePending(p, row.payload));
}

function samePending(p: ReturnType<typeof ProposalSchema.parse>, stored: Prisma.JsonValue) {
  const s = (stored ?? {}) as Record<string, unknown>;
  if (p.kind === "LINK_RESOURCE_TOPIC") return s.resourceId === p.payload.resourceId && s.topicId === p.payload.topicId;
  if (p.kind === "LINK_ACTIVITY_TOPIC") return s.activityId === p.payload.activityId && s.topicId === p.payload.topicId;
  const scope = s.scope as { id?: string } | undefined;
  return scope?.id === p.payload.scope.id && typeof s.name === "string" && s.name.toLowerCase() === p.payload.name.toLowerCase();
}

/**
 * Records suggestions an AI feature made for this student. Invalid proposals,
 * ones pointing at records that aren't the student's, and ones that would
 * change nothing are dropped (counted in `skipped`). With "Auto for low-risk"
 * and AI on, link additions run at once.
 */
export async function proposeSuggestions(userId: string, proposals: unknown[], source: ProposeSource = {}, now = new Date()): Promise<ProposeResult> {
  const result: ProposeResult = { created: 0, autoRun: 0, skipped: 0 };
  const sourceOk = await ownsAll(db, userId, {
    resources: source.resourceId ? [source.resourceId] : [],
    spaces: source.learningSpaceId ? [source.learningSpaceId] : [],
    courses: source.courseId ? [source.courseId] : [],
  });
  const messageOk = !source.aiMessageId || (await db.aIMessage.count({ where: { id: source.aiMessageId, userId, role: "ASSISTANT" } })) === 1;
  if (!sourceOk || !messageOk) return { ...result, skipped: proposals.length };

  const profile = await db.profile.findUnique({ where: { userId }, select: { aiAutonomy: true, aiEnabledAt: true } });
  const autoAllowed = profile?.aiAutonomy === "AUTO_LOW_RISK" && profile.aiEnabledAt !== null;
  const toRun: string[] = [];

  for (const raw of proposals.slice(0, 50)) {
    const parsed = ProposalSchema.safeParse(raw);
    if (!parsed.success) {
      result.skipped++;
      continue;
    }
    const p = parsed.data;
    const created = await db.$transaction(async (tx) => {
      const owned =
        p.kind === "LINK_RESOURCE_TOPIC"
          ? await ownsAll(tx, userId, { resources: [p.payload.resourceId], topics: [p.payload.topicId] })
          : p.kind === "LINK_ACTIVITY_TOPIC"
            ? await ownsAll(tx, userId, { activities: [p.payload.activityId], topics: [p.payload.topicId] })
            : await ownsAll(tx, userId, {
                spaces: p.payload.scope.kind === "space" ? [p.payload.scope.id] : [],
                courses: p.payload.scope.kind === "course" ? [p.payload.scope.id] : [],
                topics: p.payload.parentId ? [p.payload.parentId] : [],
              });
      if (!owned || (await alreadyThere(tx, userId, p))) return null;
      return tx.suggestedAction.create({
        data: {
          userId,
          kind: p.kind,
          payload: p.payload as Prisma.InputJsonValue,
          proposedBy: PROPOSED_BY_AI,
          riskLevel: riskOf(p.kind),
          resourceId: source.resourceId,
          learningSpaceId: source.learningSpaceId,
          courseId: source.courseId,
          aiMessageId: source.aiMessageId,
        },
        select: { id: true, riskLevel: true },
      });
    });
    if (!created) {
      result.skipped++;
      continue;
    }
    result.created++;
    if (autoAllowed && created.riskLevel === "LOW") toRun.push(created.id);
  }

  for (const id of toRun) {
    const run = await execute(userId, id, {}, { auto: true, now });
    if (run.ok) result.autoRun++;
  }
  return result;
}

export type ExecuteResult = { ok: true; href: string | null } | { ok: false; reason: AcceptFailure };

/**
 * Accepts one AI suggestion and runs it. The row is claimed first (PROPOSED ->
 * ACCEPTED in one conditional update), so two clicks can't run it twice.
 */
async function execute(userId: string, id: string, edit: { name?: string }, opts: { auto: boolean; now: Date }): Promise<ExecuteResult> {
  const row = await db.suggestedAction.findFirst({
    where: { id, userId, status: "PROPOSED", kind: { in: [...AI_KINDS] } },
    select: { id: true, kind: true, payload: true, proposedBy: true, riskLevel: true },
  });
  if (!row) return { ok: false, reason: "not-found" };
  // Belt and braces: the auto path only ever runs LOW risk (the database also refuses autoRun on anything else).
  if (opts.auto && row.riskLevel !== "LOW") return { ok: false, reason: "not-found" };

  const kind = row.kind as AIKind;
  const parsed = PAYLOAD_SCHEMAS[kind].safeParse(row.payload);
  const claim = await db.suggestedAction.updateMany({
    where: { id: row.id, userId, status: "PROPOSED" },
    data: { status: "ACCEPTED", decidedAt: opts.now, autoRun: opts.auto },
  });
  if (claim.count !== 1) return { ok: false, reason: "not-found" };
  if (!parsed.success) return failWith(userId, row.id, "invalid");

  try {
    const done = await run(userId, kind, parsed.data, edit, row.proposedBy === PROPOSED_BY_AI);
    if (!done.ok) return failWith(userId, row.id, done.reason);
    await db.suggestedAction.updateMany({
      where: { id: row.id, userId },
      data: { executedAt: opts.now, resultType: done.resultType, resultId: done.resultId, payload: done.payload as Prisma.InputJsonValue },
    });
    return { ok: true, href: done.href };
  } catch (error) {
    console.error("suggestion execute failed", error);
    await failWith(userId, row.id, "invalid");
    throw error;
  }
}

type RunResult =
  | { ok: true; resultType: string | null; resultId: string | null; href: string | null; payload: unknown }
  | { ok: false; reason: AcceptFailure };

// The executor. Each branch calls the same service the student's own form
// uses. There is deliberately no branch that deletes or changes academic data.
async function run(userId: string, kind: AIKind, payload: unknown, edit: { name?: string }, byAI: boolean): Promise<RunResult> {
  if (kind === "CREATE_TOPIC") {
    const p = PAYLOAD_SCHEMAS.CREATE_TOPIC.parse(payload);
    const name = edit.name ?? p.name;
    const r = await addTopic(userId, p.scope, { name, parentId: p.parentId }, { origin: byAI ? "AI" : "USER" });
    if (!r.ok) return { ok: false, reason: r.reason === "duplicate-name" ? "duplicate-name" : "target-gone" };
    const href = p.scope.kind === "space" ? `/learn/${p.scope.id}` : `/academic/courses/${p.scope.id}`;
    return { ok: true, resultType: "topic", resultId: r.id, href, payload: { ...p, name } };
  }
  if (kind === "LINK_RESOURCE_TOPIC") {
    const p = PAYLOAD_SCHEMAS.LINK_RESOURCE_TOPIC.parse(payload);
    const r = await linkResource(userId, p.resourceId, { kind: "topic", id: p.topicId });
    if (!r.ok) return { ok: false, reason: "target-gone" };
    // Only a link this suggestion created can be undone; one the student had already made is left alone.
    const created = r.link?.created ? r.link.id : null;
    return { ok: true, resultType: created ? "resource_link" : null, resultId: created, href: `/library/${p.resourceId}`, payload: p };
  }
  const p = PAYLOAD_SCHEMAS.LINK_ACTIVITY_TOPIC.parse(payload);
  const r = await addActivityTopic(userId, p.activityId, p.topicId);
  if (!r) return { ok: false, reason: "target-gone" };
  const created = r.created ? r.id : null;
  return { ok: true, resultType: created ? "activity_topic" : null, resultId: created, href: `/journal/${p.activityId}`, payload: p };
}

async function failWith(userId: string, id: string, reason: AcceptFailure): Promise<ExecuteResult> {
  // A name clash can be fixed by editing, so that one goes back to pending.
  if (reason === "duplicate-name") {
    await db.suggestedAction.updateMany({ where: { id, userId }, data: { status: "PROPOSED", decidedAt: null, autoRun: false } });
  } else {
    await db.suggestedAction.updateMany({ where: { id, userId }, data: { status: "FAILED", error: reason } });
  }
  return { ok: false, reason };
}

/** The student pressed Accept on one AI suggestion (optionally with a new topic name). */
export function acceptSuggestion(userId: string, id: string, edit: { name?: string } = {}, now = new Date()) {
  return execute(userId, id, edit, { auto: false, now });
}

/**
 * Accept several at once. Inbox suggestions need their date and time checked,
 * so they are never batch-accepted; they are counted in `needsReview`.
 */
export async function acceptSuggestions(userId: string, ids: string[], now = new Date()) {
  const rows = await db.suggestedAction.findMany({ where: { id: { in: ids }, userId, status: "PROPOSED" }, select: { id: true, kind: true } });
  let accepted = 0, failed = 0, needsReview = 0;
  for (const row of rows) {
    if ((INBOX_KINDS as readonly string[]).includes(row.kind)) {
      needsReview++;
      continue;
    }
    const r = await execute(userId, row.id, {}, { auto: false, now });
    if (r.ok) accepted++;
    else failed++;
  }
  return { accepted, failed, needsReview };
}

/** Dismiss one or more pending suggestions (any kind). */
export async function dismissSuggestions(userId: string, ids: string[], now = new Date()) {
  const { count } = await db.suggestedAction.updateMany({ where: { id: { in: ids }, userId, status: "PROPOSED" }, data: { status: "DISMISSED", decidedAt: now } });
  return count;
}

/** Takes back a link an accepted suggestion added. Only links are undoable. */
export async function undoSuggestion(userId: string, id: string, now = new Date()) {
  const row = await db.suggestedAction.findFirst({
    where: { id, userId, status: "ACCEPTED", resultType: { in: ["resource_link", "activity_topic"] }, resultId: { not: null } },
    select: { id: true, resultType: true, resultId: true },
  });
  if (!row?.resultId) return false;
  const claim = await db.suggestedAction.updateMany({ where: { id: row.id, userId, status: "ACCEPTED" }, data: { status: "UNDONE", undoneAt: now } });
  if (claim.count !== 1) return false;
  // Goes through the same services as the student's own "Remove link" buttons.
  if (row.resultType === "resource_link") await unlinkResource(userId, row.resultId);
  else await removeActivityTopic(userId, row.resultId);
  return true;
}

// ---- Reading -------------------------------------------------------------

export type SuggestionView = {
  id: string;
  kind: SuggestedActionKind;
  proposedBy: string;
  riskLevel: "LOW" | "NORMAL";
  status: string;
  createdAt: Date;
  executedAt: Date | null;
  undoneAt: Date | null;
  autoRun: boolean;
  canUndo: boolean;
  error: string | null;
  reason: string;
  quote: string | null;
  // Plain-language parts the page puts together.
  topic: { id: string | null; name: string } | null;
  resource: { id: string; title: string } | null;
  activity: { id: string; title: string } | null;
  scope: { kind: "space" | "course"; id: string; label: string } | null;
  announcement: { id: string; title: string } | null;
  payload: Prisma.JsonValue;
  resultType: string | null;
  resultId: string | null;
  missing: boolean;
};

const viewSelect = {
  id: true, kind: true, payload: true, proposedBy: true, riskLevel: true, status: true, createdAt: true,
  executedAt: true, undoneAt: true, autoRun: true, error: true, resultType: true, resultId: true,
  announcement: { select: { id: true, title: true } },
} satisfies Prisma.SuggestedActionSelect;

type Row = Prisma.SuggestedActionGetPayload<{ select: typeof viewSelect }>;

async function toViews(userId: string, rows: Row[]): Promise<SuggestionView[]> {
  const ids = { topics: new Set<string>(), resources: new Set<string>(), activities: new Set<string>(), spaces: new Set<string>(), courses: new Set<string>() };
  for (const row of rows) {
    const p = (row.payload ?? {}) as Record<string, unknown>;
    if (typeof p.topicId === "string") ids.topics.add(p.topicId);
    if (typeof p.resourceId === "string") ids.resources.add(p.resourceId);
    if (typeof p.activityId === "string") ids.activities.add(p.activityId);
    const scope = p.scope as { kind?: string; id?: string } | undefined;
    if (scope?.kind === "space" && scope.id) ids.spaces.add(scope.id);
    if (scope?.kind === "course" && scope.id) ids.courses.add(scope.id);
    if (row.resultType === "topic" && row.resultId) ids.topics.add(row.resultId);
  }
  const [topics, resources, activities, spaces, courses] = await Promise.all([
    db.topic.findMany({ where: { id: { in: [...ids.topics] }, userId }, select: { id: true, name: true } }),
    db.resource.findMany({ where: { id: { in: [...ids.resources] }, userId }, select: { id: true, title: true } }),
    db.learningActivity.findMany({ where: { id: { in: [...ids.activities] }, userId }, select: { id: true, title: true } }),
    db.learningSpace.findMany({ where: { id: { in: [...ids.spaces] }, userId }, select: { id: true, title: true } }),
    db.course.findMany({ where: { id: { in: [...ids.courses] }, userId }, select: { id: true, title: true, code: true } }),
  ]);
  const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
  const T = byId(topics), R = byId(resources), A = byId(activities), S = byId(spaces), C = byId(courses);

  return rows.map((row) => {
    const p = (row.payload ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : null);
    let missing = false;
    const need = <V,>(v: V | undefined): V | null => {
      if (v === undefined) missing = true;
      return v ?? null;
    };
    let topic: SuggestionView["topic"] = null;
    let scope: SuggestionView["scope"] = null;
    if (row.kind === "CREATE_TOPIC") {
      const sc = p.scope as { kind: "space" | "course"; id: string } | undefined;
      const label = sc?.kind === "space" ? S.get(sc.id)?.title : sc ? (C.get(sc.id) ? (C.get(sc.id)!.code ? `${C.get(sc.id)!.code} · ${C.get(sc.id)!.title}` : C.get(sc.id)!.title) : undefined) : undefined;
      scope = sc && need(label) ? { kind: sc.kind, id: sc.id, label: label! } : null;
      const createdId = row.resultType === "topic" ? row.resultId : null;
      topic = { id: createdId && T.has(createdId) ? createdId : null, name: str(p.name) ?? "" };
    } else if (row.kind === "LINK_RESOURCE_TOPIC" || row.kind === "LINK_ACTIVITY_TOPIC") {
      const t = need(T.get(str(p.topicId) ?? ""));
      topic = t ? { id: t.id, name: t.name } : null;
    }
    const resource = row.kind === "LINK_RESOURCE_TOPIC" ? need(R.get(str(p.resourceId) ?? "")) : null;
    const activity = row.kind === "LINK_ACTIVITY_TOPIC" ? need(A.get(str(p.activityId) ?? "")) : null;
    return {
      id: row.id,
      kind: row.kind,
      proposedBy: row.proposedBy,
      riskLevel: row.riskLevel,
      status: row.status,
      createdAt: row.createdAt,
      executedAt: row.executedAt,
      undoneAt: row.undoneAt,
      autoRun: row.autoRun,
      canUndo: row.status === "ACCEPTED" && row.resultId !== null && (row.resultType === "resource_link" || row.resultType === "activity_topic"),
      error: row.error,
      reason: str(p.reason) ?? "",
      quote: str(p.quote),
      topic,
      resource: resource ? { id: resource.id, title: resource.title } : null,
      activity: activity ? { id: activity.id, title: activity.title } : null,
      scope,
      announcement: row.announcement,
      payload: row.payload,
      resultType: row.resultType,
      resultId: row.resultId,
      missing,
    };
  });
}

const DONE_BY_AI_DAYS = 30;

/** Everything the Suggestions page shows: what waits for the student, and what AI did on its own lately. */
export async function listSuggestions(userId: string, now = new Date()) {
  const since = new Date(now.getTime() - DONE_BY_AI_DAYS * 24 * 60 * 60 * 1000);
  const recentSince = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [pending, doneByAI, failed, recent] = await Promise.all([
    db.suggestedAction.findMany({ where: { userId, status: "PROPOSED" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200, select: viewSelect }),
    db.suggestedAction.findMany({
      where: { userId, autoRun: true, status: { in: ["ACCEPTED", "UNDONE"] }, executedAt: { gte: since } },
      orderBy: [{ executedAt: "desc" }, { id: "desc" }],
      take: 50,
      select: viewSelect,
    }),
    db.suggestedAction.findMany({ where: { userId, status: "FAILED", decidedAt: { gte: since } }, orderBy: { decidedAt: "desc" }, take: 20, select: viewSelect }),
    // What the student accepted or dismissed lately, so a decision is visible after the card leaves the list.
    db.suggestedAction.findMany({
      where: { userId, autoRun: false, status: { in: ["ACCEPTED", "DISMISSED", "UNDONE"] }, decidedAt: { gte: recentSince } },
      orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
      take: 10,
      select: viewSelect,
    }),
  ]);
  const [p, d, f, r] = await Promise.all([toViews(userId, pending), toViews(userId, doneByAI), toViews(userId, failed), toViews(userId, recent)]);
  return { pending: p, doneByAI: d, failed: f, recent: r };
}

/**
 * Suggestions shown in context (A4): the ones waiting that came from this
 * space, course or Library entry, and the links AI added for it on its own
 * in the last 30 days (with Undo).
 */
export async function listSuggestionsFor(userId: string, source: { learningSpaceId: string } | { courseId: string } | { resourceId: string }, now = new Date()) {
  const since = new Date(now.getTime() - DONE_BY_AI_DAYS * 24 * 60 * 60 * 1000);
  const [pending, doneByAI] = await Promise.all([
    db.suggestedAction.findMany({ where: { userId, ...source, status: "PROPOSED" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50, select: viewSelect }),
    db.suggestedAction.findMany({
      where: { userId, ...source, autoRun: true, status: { in: ["ACCEPTED", "UNDONE"] }, executedAt: { gte: since } },
      orderBy: [{ executedAt: "desc" }, { id: "desc" }],
      take: 20,
      select: viewSelect,
    }),
  ]);
  const [p, d] = await Promise.all([toViews(userId, pending), toViews(userId, doneByAI)]);
  return { pending: p, doneByAI: d };
}

export async function countPendingSuggestions(userId: string) {
  return db.suggestedAction.count({ where: { userId, status: "PROPOSED" } });
}

/** The suggestions each assistant answer in a conversation made (A5), by message id, in every state. */
export async function listSuggestionsForConversation(userId: string, conversationId: string): Promise<Map<string, SuggestionView[]>> {
  const rows = await db.suggestedAction.findMany({
    where: { userId, aiMessage: { conversationId, userId } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 200,
    select: { ...viewSelect, aiMessageId: true },
  });
  const views = await toViews(userId, rows);
  const out = new Map<string, SuggestionView[]>();
  rows.forEach((row, i) => {
    if (!row.aiMessageId) return;
    out.set(row.aiMessageId, [...(out.get(row.aiMessageId) ?? []), views[i]]);
  });
  return out;
}
