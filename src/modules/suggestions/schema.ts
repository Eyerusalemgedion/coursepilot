import * as z from "zod";
import { requiredText } from "@/lib/zod-helpers";

// Suggestions made by AI (ADR-044). The Inbox rules' own kinds (ADD_TASK,
// ADD_ASSIGNMENT, ADD_EXAM) keep their schema in src/modules/inbox.
//
// This file is the allow-list: AI can only ever propose these three kinds, and
// each one only ADDS something. There is no kind that deletes, changes a
// course, assignment, exam, result or fee, so no suggestion can do that,
// whatever text the model was shown.

const id = z.string().trim().regex(/^[A-Za-z0-9]{1,64}$/);
// Why it was proposed, and (A4) the words in the student's text it came from.
const reason = z.string().trim().max(300).default("");
const quote = z.string().trim().max(300).nullable().default(null);

export const CreateTopicPayload = z.object({
  scope: z.object({ kind: z.enum(["space", "course"]), id }),
  name: requiredText(120, "Topic"),
  parentId: id.nullable().default(null),
  reason,
  quote,
});

export const LinkResourceTopicPayload = z.object({ resourceId: id, topicId: id, reason, quote });
export const LinkActivityTopicPayload = z.object({ activityId: id, topicId: id, reason, quote });

export const AI_KINDS = ["CREATE_TOPIC", "LINK_RESOURCE_TOPIC", "LINK_ACTIVITY_TOPIC"] as const;
export type AIKind = (typeof AI_KINDS)[number];

/** A proposal as an AI feature hands it over. Anything else is dropped. */
export const ProposalSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("CREATE_TOPIC"), payload: CreateTopicPayload }),
  z.object({ kind: z.literal("LINK_RESOURCE_TOPIC"), payload: LinkResourceTopicPayload }),
  z.object({ kind: z.literal("LINK_ACTIVITY_TOPIC"), payload: LinkActivityTopicPayload }),
]);
export type Proposal = z.output<typeof ProposalSchema>;

export const PAYLOAD_SCHEMAS = {
  CREATE_TOPIC: CreateTopicPayload,
  LINK_RESOURCE_TOPIC: LinkResourceTopicPayload,
  LINK_ACTIVITY_TOPIC: LinkActivityTopicPayload,
} as const;

/**
 * LOW = adding a link between two of the student's own items: reversible with
 * Undo, and the only kind that may run without asking (owner's decision 4).
 * Creating a topic, and everything academic, is NORMAL and always asks.
 */
export const LOW_RISK_KINDS = ["LINK_RESOURCE_TOPIC", "LINK_ACTIVITY_TOPIC"] as const;
export function riskOf(kind: string): "LOW" | "NORMAL" {
  return (LOW_RISK_KINDS as readonly string[]).includes(kind) ? "LOW" : "NORMAL";
}

/** Who proposed it. Rules use "rules@1" (src/lib/inbox/suggest.ts). */
export const PROPOSED_BY_AI = "ai";

// Form inputs.
export const SuggestionIdSchema = z.string().trim().regex(/^[A-Za-z0-9]{1,64}$/);
export const SuggestionIdsSchema = z.array(SuggestionIdSchema).min(1, { error: "Select at least one suggestion." }).max(100);
export const AcceptEditSchema = z.object({
  id: SuggestionIdSchema,
  // Only CREATE_TOPIC can be changed before accepting: its name.
  name: requiredText(120, "Topic").optional(),
});

export type AcceptFailure = "not-found" | "invalid" | "target-gone" | "duplicate-name";
export const ACCEPT_FAILURE_MESSAGES: Record<AcceptFailure, string> = {
  "not-found": "That suggestion was not found or was already handled.",
  invalid: "That suggestion can't be used any more. Dismiss it.",
  "target-gone": "Something it refers to no longer exists, so nothing was changed.",
  "duplicate-name": "A topic with that name already exists there. Change the name or dismiss it.",
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** The message after "Accept selected" / "Dismiss selected", from the counts in the address. */
export function batchMessage(params: Record<string, string | string[] | undefined>): string | null {
  const n = (k: string) => {
    const v = params[k];
    return typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : null;
  };
  const dismissed = n("dismissed");
  if (dismissed !== null) return plural(dismissed, "Dismissed 1 suggestion.", "Dismissed # suggestions.");
  const accepted = n("accepted");
  if (accepted === null) return null;
  const parts = [plural(accepted, "Accepted 1 suggestion.", "Accepted # suggestions.")];
  const failed = n("failed") ?? 0;
  const review = n("review") ?? 0;
  if (failed) parts.push(plural(failed, "1 couldn't be done (see below).", "# couldn't be done (see below)."));
  if (review) parts.push(plural(review, "1 from the Inbox needs its date and time checked, so it's still waiting.", "# from the Inbox need their date and time checked, so they're still waiting."));
  return parts.join(" ");
}
