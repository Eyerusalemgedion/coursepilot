import "server-only";
import * as z from "zod";
import { toDateTimeLocalValue } from "@/lib/dates";
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPE_VALUES } from "@/lib/journal";
import { UNDERSTANDING_LABELS } from "@/lib/learning-spaces";
import { MAX_SEARCH_LENGTH, type Snippet } from "@/lib/search";
import { isImageType } from "@/lib/file-types";
import { ENTRY_FIELD_LABELS, RESOURCE_FIELD_LABELS, searchLearning } from "@/modules/journal/search";
import { listActivities } from "@/modules/journal/service";
import { summarySource } from "@/modules/summaries/schema";
import { db } from "@/server/db";
import type { AITool, AIToolCall, AIToolResult } from "@/server/ai/types";
import { REF_PREFIX, type IssuedRef, type RecordType } from "./schema";

// The assistant's tools (A5, ADR-046). All read-only except
// suggest_topic_link, which only records a proposal for the student to decide
// (A3). Every lookup runs as the signed-in student: the userId comes from the
// session, never from the model. The model never sees database IDs; it sees
// short refs (J1, L1, T1) that this RefBook maps back, and only refs handed
// out here can be opened, proposed or cited.

const MAX_RESULTS = 8;
const FIELD_CHARS = 1500;
const OPEN_TEXT_CHARS = 6000;

export class RefBook {
  private byRef = new Map<string, IssuedRef>();
  private byKey = new Map<string, string>();
  private counts: Record<RecordType, number> = { entry: 0, resource: 0, topic: 0 };

  /** The ref for a record, the same one each time it comes up in this answer. */
  issue(type: RecordType, id: string, title: string): string {
    const key = `${type}:${id}`;
    const existing = this.byKey.get(key);
    if (existing) return existing;
    const ref = `${REF_PREFIX[type]}${++this.counts[type]}`;
    this.byKey.set(key, ref);
    this.byRef.set(ref, { type, id, title });
    return ref;
  }
  get(ref: string): IssuedRef | undefined {
    return this.byRef.get(ref.trim().toUpperCase());
  }
  get issued(): ReadonlyMap<string, IssuedRef> {
    return this.byRef;
  }
}

/** Student text inside our <record> blocks can't open or close one. */
export const defuseRecord = (s: string) => s.replace(/<(\/?)\s*(record|results)/gi, "<$1 $2");
const clip = (s: string | null | undefined, n: number) => {
  const t = (s ?? "").trim();
  return t.length > n ? `${t.slice(0, n)}… (cut)` : t;
};
const snip = (s: Snippet) => clip(`${s.before}${s.match}${s.after}`, 300);
const attr = (s: string) => defuseRecord(s).replace(/"/g, "'").replace(/\s+/g, " ").slice(0, 200);
const localDate = (d: Date, tz: string) => toDateTimeLocalValue(d, tz).slice(0, 10);

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Use YYYY-MM-DD." });
const ref = z.string().trim().regex(/^[JLTjlt]\d{1,3}$/, { error: "Use a ref a tool returned, like J1." });

const SearchInput = z.object({ query: z.string().trim().min(1).max(MAX_SEARCH_LENGTH), from: date.optional(), to: date.optional() });
const ListInput = z.object({ from: date, to: date, type: z.enum(ACTIVITY_TYPE_VALUES).optional() });
const OpenInput = z.object({ ref });
const SuggestInput = z.object({ record: ref, topic: ref, reason: z.string().trim().min(1).max(300) });

export const ASSISTANT_TOOLS: AITool[] = [
  {
    name: "search",
    description:
      "Full-text search of the student's journal entries, Library entries (notes, files, links) and topics. Matches words and word beginnings in any language. Give from/to (YYYY-MM-DD, the student's calendar days) to search only journal entries in that period. Returns refs you can open or cite.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "A few key words, not a sentence." }, from: { type: "string" }, to: { type: "string" } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "list_entries",
    description: "The student's journal entries between two dates (YYYY-MM-DD, both included), newest first, up to 20. Use for questions like 'what did I do last week'. Optionally only one type of entry.",
    inputSchema: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" }, type: { type: "string", enum: [...ACTIVITY_TYPE_VALUES] } },
      required: ["from", "to"],
      additionalProperties: false,
    },
  },
  {
    name: "open_record",
    description: "The full content of one record by its ref (J… journal entry, L… Library entry, T… topic) from an earlier result.",
    inputSchema: { type: "object", properties: { ref: { type: "string" } }, required: ["ref"], additionalProperties: false },
  },
  {
    name: "suggest_topic_link",
    description:
      "Propose linking a journal entry (J…) or Library entry (L…) to a topic (T…) when it clearly belongs there and isn't linked yet. This only proposes: the student accepts or dismisses it. Use it only when the student asks for it or it clearly helps.",
    inputSchema: {
      type: "object",
      properties: { record: { type: "string" }, topic: { type: "string" }, reason: { type: "string", description: "One short sentence." } },
      required: ["record", "topic", "reason"],
      additionalProperties: false,
    },
  },
];

export type ToolContext = { userId: string; timeZone: string; refs: RefBook; proposals: unknown[] };

/** Runs one tool call. Bad input or an unknown ref comes back as an error result the model can read, never an exception. */
export async function runTool(ctx: ToolContext, call: AIToolCall): Promise<AIToolResult> {
  const result = (content: string, isError = false): AIToolResult => ({ type: "tool_result", toolUseId: call.id, content, ...(isError ? { isError } : {}) });
  try {
    if (call.name === "search") {
      const input = SearchInput.safeParse(call.input);
      if (!input.success) return result("Invalid input: give a short query, and dates as YYYY-MM-DD.", true);
      return result(await search(ctx, input.data));
    }
    if (call.name === "list_entries") {
      const input = ListInput.safeParse(call.input);
      if (!input.success) return result("Invalid input: give from and to as YYYY-MM-DD.", true);
      return result(await listEntries(ctx, input.data));
    }
    if (call.name === "open_record") {
      const input = OpenInput.safeParse(call.input);
      const rec = input.success ? ctx.refs.get(input.data.ref) : undefined;
      if (!rec) return result("Unknown ref. Use a ref from an earlier result in this answer.", true);
      return result(await openRecord(ctx, rec));
    }
    if (call.name === "suggest_topic_link") {
      const input = SuggestInput.safeParse(call.input);
      if (!input.success) return result("Invalid input: record (J… or L…), topic (T…) and a short reason.", true);
      const record = ctx.refs.get(input.data.record);
      const topic = ctx.refs.get(input.data.topic);
      if (!record || record.type === "topic" || !topic || topic.type !== "topic") return result("Unknown refs: record must be a J… or L… ref and topic a T… ref from earlier results.", true);
      if (ctx.proposals.length >= 5) return result("Enough proposals for one answer.", true);
      ctx.proposals.push(
        record.type === "resource"
          ? { kind: "LINK_RESOURCE_TOPIC", payload: { resourceId: record.id, topicId: topic.id, reason: input.data.reason } }
          : { kind: "LINK_ACTIVITY_TOPIC", payload: { activityId: record.id, topicId: topic.id, reason: input.data.reason } },
      );
      return result("Proposed. The student will see it under your answer and decide; nothing has changed yet. Don't say it was done.");
    }
    return result(`There is no tool called ${call.name}.`, true);
  } catch (error) {
    console.error("assistant tool failed", call.name, error);
    return result("The lookup failed. Try again or answer with what you have.", true);
  }
}

async function search(ctx: ToolContext, input: z.output<typeof SearchInput>) {
  const filter = input.from || input.to ? { from: input.from, to: input.to } : {};
  const r = await searchLearning(ctx.userId, { query: input.query, filter, timeZone: ctx.timeZone });
  const lines: string[] = [];
  for (const { activity: a, matches } of r.entries.slice(0, MAX_RESULTS)) {
    const refKey = ctx.refs.issue("entry", a.id, a.title);
    const found = matches.map((m) => `${ENTRY_FIELD_LABELS[m.field]}: ${snip(m.snippet)}`).join("\n");
    lines.push(`<record ref="${refKey}" type="journal entry" date="${localDate(a.occurredAt, ctx.timeZone)}" kind="${ACTIVITY_TYPE_LABELS[a.type]}" title="${attr(a.title)}">\n${defuseRecord(found)}\n</record>`);
  }
  for (const { resource: res, matches } of r.resources.slice(0, MAX_RESULTS)) {
    const refKey = ctx.refs.issue("resource", res.id, res.title);
    const found = matches.map((m) => `${RESOURCE_FIELD_LABELS[m.field]}: ${snip(m.snippet)}`).join("\n");
    lines.push(`<record ref="${refKey}" type="Library entry" kind="${res.type.toLowerCase()}" title="${attr(res.title)}">\n${defuseRecord(found)}\n</record>`);
  }
  for (const t of r.topics.slice(0, MAX_RESULTS)) {
    const refKey = ctx.refs.issue("topic", t.id, t.name);
    const place = t.learningSpace?.title ?? (t.course ? (t.course.code ? `${t.course.code} ${t.course.title}` : t.course.title) : "");
    lines.push(`<record ref="${refKey}" type="topic" title="${attr(t.parent ? `${t.parent.name} › ${t.name}` : t.name)}" in="${attr(place)}" understanding="${UNDERSTANDING_LABELS[t.understanding]}"></record>`);
  }
  if (lines.length === 0) return `<results query="${attr(input.query)}">No matches.</results>`;
  return `<results query="${attr(input.query)}">\n${lines.join("\n")}\n</results>`;
}

async function listEntries(ctx: ToolContext, input: z.output<typeof ListInput>) {
  const page = await listActivities(ctx.userId, { filter: { from: input.from, to: input.to, type: input.type }, timeZone: ctx.timeZone, take: 20 });
  const items = page?.items ?? [];
  if (items.length === 0) return `<results from="${input.from}" to="${input.to}">No journal entries in this period.</results>`;
  const lines = items.map((a) => {
    const refKey = ctx.refs.issue("entry", a.id, a.title);
    const where = a.course ? (a.course.code ?? a.course.title) : (a.learningSpace?.title ?? "");
    const topics = a.topics.map((t) => t.topic.name).join(", ");
    return `<record ref="${refKey}" type="journal entry" date="${localDate(a.occurredAt, ctx.timeZone)}" kind="${ACTIVITY_TYPE_LABELS[a.type]}" title="${attr(a.title)}" in="${attr(where)}" topics="${attr(topics)}">\n${defuseRecord(clip(a.learned, 300))}\n</record>`;
  });
  return `<results from="${input.from}" to="${input.to}">\n${lines.join("\n")}\n</results>`;
}

async function openRecord(ctx: ToolContext, rec: IssuedRef) {
  const { userId, timeZone, refs } = ctx;
  if (rec.type === "entry") {
    const a = await db.learningActivity.findFirst({
      where: { id: rec.id, userId },
      include: {
        course: { select: { title: true, code: true } },
        learningSpace: { select: { title: true } },
        topics: { where: { userId }, select: { topic: { select: { id: true, name: true } } } },
        resources: { where: { userId }, select: { resource: { select: { id: true, title: true } } } },
      },
    });
    if (!a) return "This record no longer exists.";
    const topicRefs = a.topics.map((t) => `${t.topic.name} [${refs.issue("topic", t.topic.id, t.topic.name)}]`).join(", ");
    const resourceRefs = a.resources.map((r) => `${r.resource.title} [${refs.issue("resource", r.resource.id, r.resource.title)}]`).join(", ");
    const fields = [
      ["Description", a.description],
      ["What I learned", a.learned],
      ["What I practiced", a.practiced],
      ["What confused me", a.confusedBy],
      ["Next steps", a.nextSteps],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${clip(v, FIELD_CHARS)}`);
    const question = a.confusedBy ? (a.questionResolvedAt ? `Question resolved: ${clip(a.questionAnswer, 500) || "yes"}` : "Question: still open") : null;
    const head = [
      `Date: ${localDate(a.occurredAt, timeZone)}`,
      `Kind: ${ACTIVITY_TYPE_LABELS[a.type]}`,
      a.durationMinutes ? `Duration: ${a.durationMinutes} minutes` : null,
      a.course ? `Course: ${a.course.code ? `${a.course.code} ` : ""}${a.course.title}` : null,
      a.learningSpace ? `Learning Space: ${a.learningSpace.title}` : null,
      topicRefs ? `Topics: ${topicRefs}` : null,
      resourceRefs ? `Library entries: ${resourceRefs}` : null,
      question,
    ].filter(Boolean);
    return `<record ref="${refs.issue("entry", a.id, a.title)}" type="journal entry" title="${attr(a.title)}">\n${defuseRecord([...head, ...fields].join("\n"))}\n</record>`;
  }
  if (rec.type === "resource") {
    const r = await db.resource.findFirst({
      where: { id: rec.id, userId },
      select: {
        id: true, type: true, title: true, author: true, url: true, description: true, textStatus: true, extractedText: true,
        file: { select: { mimeType: true, originalName: true } },
        links: { where: { userId }, select: { topic: { select: { id: true, name: true } }, learningSpace: { select: { title: true } }, course: { select: { title: true, code: true } } } },
      },
    });
    if (!r) return "This record no longer exists.";
    const source = summarySource({ ...r, isImage: !!r.file && isImageType(r.file.mimeType) });
    const text = source.ok ? source.text : r.type === "NOTE" ? (r.description ?? "") : r.type === "FILE" ? (r.extractedText ?? "") : (r.description ?? "");
    const linked = r.links
      .map((l) => (l.topic ? `topic ${l.topic.name} [${refs.issue("topic", l.topic.id, l.topic.name)}]` : l.learningSpace ? `space ${l.learningSpace.title}` : l.course ? `course ${l.course.code ?? l.course.title}` : null))
      .filter(Boolean)
      .join(", ");
    const head = [
      `Kind: ${r.type.toLowerCase()}`,
      r.author ? `Author: ${r.author}` : null,
      r.url ? `Address: ${r.url}` : null,
      r.file ? `File: ${r.file.originalName}` : null,
      linked ? `Linked to: ${linked}` : null,
      r.type === "FILE" && !source.ok ? "CoursePilot has no readable text for this file." : null,
      r.type !== "NOTE" && r.type !== "FILE" ? "CoursePilot doesn't open web pages, videos or books; only what the student wrote about it is here." : null,
    ].filter(Boolean);
    return `<record ref="${refs.issue("resource", r.id, r.title)}" type="Library entry" title="${attr(r.title)}">\n${defuseRecord([...head, text ? `Text:\n${clip(text, OPEN_TEXT_CHARS)}` : ""].filter(Boolean).join("\n"))}\n</record>`;
  }
  const t = await db.topic.findFirst({
    where: { id: rec.id, userId },
    select: {
      id: true, name: true, understanding: true, understandingUpdatedAt: true,
      parent: { select: { name: true } },
      children: { where: { userId }, select: { id: true, name: true } },
      learningSpace: { select: { title: true } },
      course: { select: { title: true, code: true } },
      activityLinks: { where: { userId }, orderBy: { activity: { occurredAt: "desc" } }, take: 10, select: { activity: { select: { id: true, title: true, occurredAt: true } } } },
      resourceLinks: { where: { userId }, take: 10, select: { resource: { select: { id: true, title: true } } } },
    },
  });
  if (!t) return "This record no longer exists.";
  const place = t.learningSpace ? `Learning Space ${t.learningSpace.title}` : t.course ? `course ${t.course.code ?? ""} ${t.course.title}`.trim() : "";
  const lines = [
    t.parent ? `Subtopic of: ${t.parent.name}` : null,
    place ? `In: ${place}` : null,
    `Understanding (set by the student): ${UNDERSTANDING_LABELS[t.understanding]} since ${localDate(t.understandingUpdatedAt, timeZone)}`,
    t.children.length ? `Subtopics: ${t.children.map((c) => `${c.name} [${refs.issue("topic", c.id, c.name)}]`).join(", ")}` : null,
    t.activityLinks.length
      ? `Recent journal entries: ${t.activityLinks.map((l) => `${localDate(l.activity.occurredAt, timeZone)} ${l.activity.title} [${refs.issue("entry", l.activity.id, l.activity.title)}]`).join("; ")}`
      : "No journal entries yet.",
    t.resourceLinks.length ? `Library entries: ${t.resourceLinks.map((l) => `${l.resource.title} [${refs.issue("resource", l.resource.id, l.resource.title)}]`).join(", ")}` : null,
  ].filter(Boolean);
  return `<record ref="${refs.issue("topic", t.id, t.name)}" type="topic" title="${attr(t.name)}">\n${defuseRecord(lines.join("\n"))}\n</record>`;
}
