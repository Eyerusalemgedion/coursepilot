import { describe, expect, it } from "vitest";
import { pickNextSteps, type NextStepsInput } from "./next-steps";

// A6 (ADR-047): fixed rules over the student's own records.
const tz = "Africa/Addis_Ababa";
const now = new Date("2026-12-16T09:00:00Z"); // Wed 16 Dec, 12:00 in Addis Ababa
const today = new Date("2026-12-16T00:00:00Z");
const at = (s: string) => new Date(s);
const cs101 = { id: "c1", title: "Algorithms", code: "CS101" };
const base: NextStepsInput = { now, timeZone: tz, today, assignments: [], assessments: [], tasks: [], practice: [], questions: [], continues: [], goals: [] };
const topic = (o: Partial<NextStepsInput["practice"][number]> = {}): NextStepsInput["practice"][number] => ({
  id: "t1", name: "Recursion", reason: "needs-review", understandingUpdatedAt: at("2026-12-03T09:00:00Z"), course: null, learningSpace: null, lastPracticed: null, ...o,
});

describe("pickNextSteps", () => {
  it("is empty without records", () => {
    expect(pickNextSteps(base)).toEqual([]);
  });

  it("picks one of each kind in a fixed order, at most three, each with its reason and link", () => {
    const steps = pickNextSteps({
      ...base,
      assignments: [{ id: "a1", title: "Lab 3", dueAt: at("2026-12-17T20:59:00Z"), course: cs101 }],
      practice: [topic()],
      questions: [{ id: "q1", title: "Graphs", confusedBy: "Why BFS needs a queue", occurredAt: at("2026-12-10T09:00:00Z") }],
      continues: [{ id: "e1", title: "Sorting", nextSteps: "Try quicksort", occurredAt: at("2026-12-12T09:00:00Z") }],
    });
    expect(steps).toEqual([
      { kind: "deadline", title: "Finish Lab 3", reason: "Due tomorrow · CS101, and not marked submitted.", href: "/academic/courses/c1", action: "Open the course" },
      { kind: "practice", title: "Practise Recursion", reason: "You marked it “Needs review” on Dec 3.", href: "/journal/new?type=PRACTICED&topic=t1", action: "Record practice" },
      {
        kind: "question",
        title: "Clear up: Why BFS needs a queue",
        reason: "You wrote this confused you in “Graphs” on Dec 10, and it isn't marked resolved.",
        href: "/journal/q1",
        action: "Open the entry",
      },
    ]);
  });

  it("puts an overdue item before an upcoming one and ignores deadlines too far out or too old", () => {
    const steps = pickNextSteps({
      ...base,
      assignments: [
        { id: "a1", title: "Far", dueAt: at("2027-01-10T09:00:00Z"), course: null },
        { id: "a2", title: "Ancient", dueAt: at("2026-11-01T09:00:00Z"), course: null },
        { id: "a3", title: "Soon", dueAt: at("2026-12-19T09:00:00Z"), course: null },
      ],
      tasks: [
        { id: "t1", title: "Email the tutor", kind: "TASK", dueAt: at("2026-12-14T09:00:00Z") },
        { id: "t2", title: "Study group", kind: "EVENT", dueAt: at("2026-12-13T09:00:00Z") },
      ],
    });
    expect(steps).toEqual([{ kind: "deadline", title: "Email the tutor", reason: "Overdue by 2 days, and not done yet.", href: "/tasks", action: "Open tasks" }]);
  });

  it("counts days in the student's time zone", () => {
    // 23:30 UTC on the 16th is already the 17th in Addis Ababa (UTC+3).
    const steps = pickNextSteps({ ...base, assignments: [{ id: "a1", title: "Essay", dueAt: at("2026-12-16T23:30:00Z"), course: null }] });
    expect(steps[0].reason).toBe("Due tomorrow, and not marked submitted.");
  });

  it("practises a topic of the course with an exam soon first, and says so", () => {
    const steps = pickNextSteps({
      ...base,
      assessments: [{ id: "x1", title: "Midterm", kind: "EXAM", scheduledAt: at("2026-12-25T06:00:00Z"), course: cs101 }],
      practice: [
        topic({ id: "t1", name: "Painting" }),
        topic({ id: "t2", name: "Graphs", reason: "not-practiced", understandingUpdatedAt: at("2026-11-20T09:00:00Z"), course: { id: "c1" }, lastPracticed: { occurredAt: at("2026-11-25T09:00:00Z") } }),
      ],
    });
    expect(steps.map((s) => s.title)).toEqual(["Practise Graphs"]);
    expect(steps[0].reason).toBe("“Studying” since Nov 20, last practised Nov 25. Your CS101 exam is in 9 days.");
  });

  it("an exam within a week is itself a step", () => {
    const steps = pickNextSteps({ ...base, assessments: [{ id: "x1", title: "Quiz 2", kind: "QUIZ", scheduledAt: at("2026-12-18T06:00:00Z"), course: cs101 }] });
    expect(steps[0]).toMatchObject({ title: "Prepare for Quiz 2", reason: "Quiz for CS101: in 2 days." });
  });

  it("fills with a next step from the journal and a goal when nothing else waits", () => {
    const steps = pickNextSteps({
      ...base,
      continues: [{ id: "e1", title: "Sorting", nextSteps: "Try quicksort on linked lists", occurredAt: at("2026-12-12T09:00:00Z") }],
      goals: [{ id: "g1", title: "Finish chapter 4", targetDate: at("2026-12-18T00:00:00Z"), learningSpace: { id: "s1", title: "Algorithms" } }],
    });
    expect(steps).toEqual([
      { kind: "continue", title: "Try quicksort on linked lists", reason: "The next step you wrote in “Sorting” on Dec 12.", href: "/journal/new?continue=e1", action: "Continue" },
      { kind: "goal", title: "Finish chapter 4", reason: "Goal in Algorithms; its target date is in 2 days.", href: "/learn/s1", action: "Open the space" },
    ]);
  });
});
