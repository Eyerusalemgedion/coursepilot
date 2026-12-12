import type { TargetGroup } from "./forms";

type TopicRow = { id: string; name: string; parentId: string | null };
type Targets = {
  spaces: { id: string; title: string; topics: TopicRow[] }[];
  courses: { id: string; title: string; code: string | null; topics: TopicRow[] }[];
};

/** Main topics, each followed by its subtopics ("Grid" under "CSS" reads "CSS › Grid"). */
function orderedTopics(topics: TopicRow[]) {
  const names = new Map(topics.map((t) => [t.id, t.name]));
  const parents = topics.filter((t) => !t.parentId);
  return parents.flatMap((p) => [p, ...topics.filter((t) => t.parentId === p.id)]).map((t) => ({
    id: t.id,
    label: t.parentId ? `${names.get(t.parentId)} › ${t.name}` : t.name,
  }));
}

const courseName = (c: { title: string; code: string | null }) => (c.code ? `${c.code} ${c.title}` : c.title);

/** Spaces and courses only: the checkboxes on the add form. */
export function spaceAndCourseGroups(t: Targets, exclude: Set<string> = new Set()): TargetGroup[] {
  return [
    { label: "Learning Spaces", options: t.spaces.map((s) => ({ value: `space:${s.id}`, label: s.title })).filter((o) => !exclude.has(o.value)) },
    { label: "Courses", options: t.courses.map((c) => ({ value: `course:${c.id}`, label: courseName(c) })).filter((o) => !exclude.has(o.value)) },
  ];
}

/** Everything, with topics grouped under their space or course: the picker on an entry's page. */
export function allTargetGroups(t: Targets, exclude: Set<string> = new Set()): TargetGroup[] {
  const topicGroups: TargetGroup[] = [
    ...t.spaces.filter((s) => s.topics.length).map((s) => ({ label: `Topics in ${s.title}`, options: orderedTopics(s.topics).map((x) => ({ value: `topic:${x.id}`, label: x.label })) })),
    ...t.courses.filter((c) => c.topics.length).map((c) => ({ label: `Topics in ${courseName(c)}`, options: orderedTopics(c.topics).map((x) => ({ value: `topic:${x.id}`, label: x.label })) })),
  ];
  return [...spaceAndCourseGroups(t, exclude), ...topicGroups.map((g) => ({ ...g, options: g.options.filter((o) => !exclude.has(o.value)) }))];
}
