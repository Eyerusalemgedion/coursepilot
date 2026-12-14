import * as z from "zod";
import { parseDateOnly, todayDateOnly } from "@/lib/dates";
import { ACTIVITY_TYPE_VALUES, MAX_DURATION_MINUTES, occurredAtFrom, REFLECTION_MAX } from "@/lib/journal";
import { UNDERSTANDING_VALUES, type UnderstandingLevel } from "@/lib/learning-spaces";
import { optionalId, optionalInt, optionalText, requiredText } from "@/lib/zod-helpers";

// One form for adding and editing a journal entry (H1). Dates are typed in the
// student's own time zone, so the schema is built per request with that zone.
// IDs (course, space, topics, resources) are only checked for shape here; the
// service checks each one belongs to the student, inside the same transaction.

const TIME_OR_EMPTY = /^(([01]\d|2[0-3]):[0-5]\d)?$/;
const ID = /^[A-Za-z0-9]{1,64}$/;
const MAX_LINKS = 50;

const idList = (label: string) =>
  z
    .array(z.string().regex(ID, { error: `One of the ${label} wasn't recognised. Please reload the page.` }))
    .max(MAX_LINKS, { error: `Link at most ${MAX_LINKS} ${label}.` })
    .transform((ids) => [...new Set(ids)]);

export function activityFormSchema(timeZone: string, now: Date = new Date()) {
  return z
    .object({
      type: z.enum(ACTIVITY_TYPE_VALUES, { error: "Please choose what you did." }),
      title: requiredText(200, "Title"),
      description: optionalText(5000, "Description"),
      // Checked field by field so every problem shows at once, not only after the rest is valid.
      date: z
        .string()
        .trim()
        .superRefine((v, ctx) => {
          if (v === "") ctx.addIssue({ code: "custom", message: "Date is required." });
          else if (!parseDateOnly(v)) ctx.addIssue({ code: "custom", message: "Date must be a valid date." });
          else if (Date.parse(v) > todayDateOnly(now, timeZone).getTime()) ctx.addIssue({ code: "custom", message: "The date can't be in the future. Plan future study in Tasks." });
        }),
      time: z.string().trim().regex(TIME_OR_EMPTY, { error: "Use a time like 14:30, or leave it empty." }),
      durationMinutes: optionalInt("Duration", 1, MAX_DURATION_MINUTES),
      courseId: optionalId,
      learningSpaceId: optionalId,
      learned: optionalText(REFLECTION_MAX, "What you learned"),
      practiced: optionalText(REFLECTION_MAX, "What you practiced"),
      confusedBy: optionalText(REFLECTION_MAX, "What confused you"),
      nextSteps: optionalText(REFLECTION_MAX, "What's next"),
      topicIds: idList("topics"),
      resourceIds: idList("Library entries"),
      // The earlier entry this one continues (H6, "Continue"); only used when adding.
      continuesId: optionalId.optional().transform((v) => v ?? null),
      // topicId -> new level. "" (no change) is dropped before parsing.
      understanding: z.record(z.string().regex(ID), z.enum(UNDERSTANDING_VALUES, { error: "Please choose a level." })),
    })
    .transform((v, ctx) => {
      const time = v.time === "" ? null : v.time;
      const occurredAt = occurredAtFrom(v.date, time, timeZone);
      if (!occurredAt) {
        ctx.addIssue({ code: "custom", path: ["date"], message: "Date must be a valid date." });
        return z.NEVER;
      }
      // A level can only be set for a topic linked to this entry.
      const understanding = Object.entries(v.understanding).filter(([topicId]) => v.topicIds.includes(topicId)) as [string, UnderstandingLevel][];
      return {
        type: v.type,
        title: v.title,
        description: v.description,
        occurredAt,
        hasTime: time !== null,
        durationMinutes: v.durationMinutes,
        courseId: v.courseId,
        learningSpaceId: v.learningSpaceId,
        learned: v.learned,
        practiced: v.practiced,
        confusedBy: v.confusedBy,
        nextSteps: v.nextSteps,
        topicIds: v.topicIds,
        resourceIds: v.resourceIds,
        continuesId: v.continuesId,
        understanding: new Map(understanding),
      };
    });
}

export type ActivityInput = z.output<ReturnType<typeof activityFormSchema>>;

/** Text fields echoed back to the form after an error (React resets forms after an action). */
export const ACTIVITY_FIELDS = [
  "type",
  "title",
  "description",
  "date",
  "time",
  "durationMinutes",
  "courseId",
  "learningSpaceId",
  "learned",
  "practiced",
  "confusedBy",
  "nextSteps",
] as const;

/** Reads the form's repeated and per-topic fields into the shape the schema expects. */
export function activityFormValues(formData: FormData) {
  const text = (key: string) => {
    const v = formData.get(key);
    return typeof v === "string" ? v : "";
  };
  const all = (key: string) => formData.getAll(key).filter((v): v is string => typeof v === "string" && v !== "");
  const understanding: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("understanding:") && typeof value === "string" && value !== "") understanding[key.slice("understanding:".length)] = value;
  }
  const fields = Object.fromEntries(ACTIVITY_FIELDS.map((k) => [k, text(k)])) as Record<(typeof ACTIVITY_FIELDS)[number], string>;
  return { ...fields, continuesId: text("continuesId"), topicIds: all("topicId"), resourceIds: all("resourceId"), understanding };
}

// ---- Timeline filters (H2) -------------------------------------------------
// Read from the URL, so anything malformed is dropped rather than shown as an
// error. IDs are only checked for shape; the service only ever matches the
// student's own rows, so a stranger's ID simply finds nothing.

const DATE_PARAM = /^\d{4}-\d{2}-\d{2}$/;
const optionalParam = (re: RegExp) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && re.test(v) ? v : undefined))
    .catch(undefined);
const dateParam = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && DATE_PARAM.test(v) && parseDateOnly(v) ? v : undefined))
  .catch(undefined);

export const JournalFilterSchema = z
  .object({
    type: z.enum(ACTIVITY_TYPE_VALUES).optional().catch(undefined),
    course: optionalParam(ID),
    space: optionalParam(ID),
    topic: optionalParam(ID),
    from: dateParam,
    to: dateParam,
  })
  // A range typed backwards ("from" after "to") is read the right way round.
  .transform((f) => (f.from && f.to && f.from > f.to ? { ...f, from: f.to, to: f.from } : f));

export type JournalFilter = Partial<z.output<typeof JournalFilterSchema>>;
export const JOURNAL_FILTER_KEYS = ["type", "course", "space", "topic", "from", "to"] as const;

export function hasFilters(f: JournalFilter) {
  return JOURNAL_FILTER_KEYS.some((k) => f[k] !== undefined);
}

/** The filters as URL parameters, for links that keep them (paging, "see all"). */
export function filterParams(f: JournalFilter, extra: Record<string, string> = {}) {
  const p = new URLSearchParams();
  for (const k of JOURNAL_FILTER_KEYS) {
    const v = f[k];
    if (v) p.set(k, v);
  }
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p.toString();
}

// ---- Open questions (H6) ---------------------------------------------------

/** Marking a question resolved, with an optional answer in the student's words. */
export const ResolveQuestionSchema = z.object({
  id: z.string().regex(ID, { error: "That journal entry was not found." }),
  answer: optionalText(REFLECTION_MAX, "The answer"),
});

export const QUESTION_STATUSES = ["open", "resolved"] as const;
export const QuestionStatusSchema = z.enum(QUESTION_STATUSES).catch("open");
