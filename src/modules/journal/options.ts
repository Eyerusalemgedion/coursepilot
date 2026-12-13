import "server-only";
import type { JournalOptions } from "./forms";
import { listJournalOptions } from "./service";

type TopicRow = { id: string; name: string; parentId: string | null; understanding: JournalOptions["topicGroups"][number]["topics"][number]["understanding"] };

/** Main topics, each followed by its subtopics ("Grid" under "CSS" reads "CSS › Grid"). */
function ordered(topics: TopicRow[]) {
  const names = new Map(topics.map((t) => [t.id, t.name]));
  return topics
    .filter((t) => !t.parentId)
    .flatMap((p) => [p, ...topics.filter((t) => t.parentId === p.id)])
    .map((t) => ({ id: t.id, label: t.parentId ? `${names.get(t.parentId)} › ${t.name}` : t.name, understanding: t.understanding }));
}

const courseName = (c: { title: string; code: string | null }) => (c.code ? `${c.code} ${c.title}` : c.title);

/** The entry form's choices, all from the student's own data. */
export async function journalOptions(userId: string, keep: { learningSpaceId?: string | null } = {}): Promise<JournalOptions> {
  const o = await listJournalOptions(userId, keep);
  return {
    courses: o.courses.map((c) => ({ id: c.id, label: c.status === "DROPPED" ? `${courseName(c)} (dropped)` : courseName(c) })),
    spaces: o.spaces.map((s) => ({ id: s.id, label: s.title })),
    topicGroups: [
      ...o.spaces.map((s) => ({ label: `Topics in ${s.title}`, topics: ordered(s.topics) })),
      ...o.courses.map((c) => ({ label: `Topics in ${courseName(c)}`, topics: ordered(c.topics) })),
    ],
    resources: o.resources,
  };
}
