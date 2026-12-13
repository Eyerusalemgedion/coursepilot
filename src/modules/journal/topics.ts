import "server-only";
import { fileSelect } from "@/modules/library/service";
import { db } from "@/server/db";
import { listActivities } from "./service";

// Topic history (Phase 4, H3). Everything recorded about one topic: its
// understanding over time (TopicUnderstandingChange, ADR-039), the journal
// entries about it or its subtopics, the Library entries linked to it or used
// in those entries, and what confused the student along the way. Ownership:
// the topic is looked up with `{ id, userId }` and every related query filters
// by `userId` too.

export const TOPIC_HISTORY_ENTRIES = 50;

export async function getTopicHistory(userId: string, topicId: string, timeZone: string) {
  const topic = await db.topic.findFirst({
    where: { id: topicId, userId },
    select: {
      id: true,
      name: true,
      understanding: true,
      understandingUpdatedAt: true,
      createdAt: true,
      parent: { select: { id: true, name: true } },
      children: { where: { userId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, understanding: true } },
      learningSpace: { select: { id: true, title: true, icon: true, color: true } },
      course: { select: { id: true, title: true, code: true } },
    },
  });
  if (!topic) return null;
  const topicIds = [topic.id, ...topic.children.map((c) => c.id)];

  const [changes, page, linked, used, confusions] = await Promise.all([
    db.topicUnderstandingChange.findMany({
      where: { userId, topicId: topic.id },
      orderBy: [{ changedAt: "asc" }, { id: "asc" }],
      select: { id: true, from: true, to: true, changedAt: true, activity: { select: { id: true, title: true } } },
    }),
    listActivities(userId, { filter: { topic: topic.id }, timeZone, take: TOPIC_HISTORY_ENTRIES }),
    db.resource.findMany({
      where: { userId, links: { some: { userId, topicId: { in: topicIds } } } },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      select: { id: true, type: true, title: true, domain: true, author: true, file: { select: fileSelect } },
    }),
    db.resource.findMany({
      where: { userId, activityLinks: { some: { userId, activity: { userId, topics: { some: { userId, topicId: { in: topicIds } } } } } } },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      select: { id: true, type: true, title: true, domain: true, author: true, file: { select: fileSelect } },
    }),
    db.learningActivity.findMany({
      where: { userId, confusedBy: { not: null }, topics: { some: { userId, topicId: { in: topicIds } } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      select: { id: true, title: true, confusedBy: true, occurredAt: true, hasTime: true },
    }),
  ]);

  // One list of Library entries: linked to the topic first, then the ones only used in its entries.
  const linkedIds = new Set(linked.map((r) => r.id));
  const resources = [...linked.map((r) => ({ ...r, linked: true })), ...used.filter((r) => !linkedIds.has(r.id)).map((r) => ({ ...r, linked: false }))];

  return { topic, changes, entries: page!.items, moreEntries: page!.nextCursor !== null, resources, confusions };
}

/**
 * Every topic with how often it appears in the journal and when it last did,
 * grouped by the space or course it belongs to (the Topics tab).
 */
export async function listTopicIndex(userId: string) {
  const [spaces, courses] = await Promise.all([
    db.learningSpace.findMany({
      where: { userId, topics: { some: {} } },
      orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { title: "asc" }],
      select: { id: true, title: true, icon: true, color: true, archivedAt: true, topics: { where: { userId }, orderBy: topicOrder, select: topicRow(userId) } },
    }),
    db.course.findMany({
      where: { userId, topics: { some: {} } },
      orderBy: { title: "asc" },
      select: { id: true, title: true, code: true, status: true, topics: { where: { userId }, orderBy: topicOrder, select: topicRow(userId) } },
    }),
  ]);
  return { spaces, courses };
}

const topicOrder = [{ parentId: { sort: "asc" as const, nulls: "first" as const } }, { createdAt: "asc" as const }, { id: "asc" as const }];
const topicRow = (userId: string) => ({
  id: true,
  name: true,
  parentId: true,
  understanding: true,
  _count: { select: { activityLinks: { where: { userId } } } },
  activityLinks: { where: { userId }, orderBy: { activity: { occurredAt: "desc" as const } }, take: 1, select: { activity: { select: { occurredAt: true, hasTime: true } } } },
});
