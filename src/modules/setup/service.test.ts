import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { getSetupStatus, hideSetupCard } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const NOW = new Date("2026-12-11T09:00:00Z");
const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("setup status (ADR-028)", () => {
  it("is computed from the student's rows, not stored flags", async () => {
    const user = await createTestUser("a@example.com");
    let s = await getSetupStatus(user.id, NOW);
    expect(s).toMatchObject({ next: "institution", complete: false, hidden: false, doneCount: 0 });

    const inst = await db.institution.create({ data: { userId: user.id, name: "Addis Ababa University", shortName: "AAU" } });
    await db.program.create({ data: { userId: user.id, institutionId: inst.id, name: "Computer Science" } });
    // A past term doesn't count as current.
    await db.term.create({ data: { userId: user.id, name: "Semester I", type: "SEMESTER", startDate: day("2026-02-01"), endDate: day("2026-06-30") } });
    s = await getSetupStatus(user.id, NOW);
    expect(s.next).toBe("term");
    expect(s.items.find((i) => i.step === "term")!.detail).toBe("None of your terms covers today");
    expect(s.items[0].detail).toBe("AAU");

    await db.term.create({ data: { userId: user.id, name: "Semester II", type: "SEMESTER", startDate: day("2026-11-01"), endDate: day("2027-03-31") } });
    await db.course.create({ data: { userId: user.id, title: "Distributed Systems" } });
    s = await getSetupStatus(user.id, NOW);
    expect(s).toMatchObject({ next: null, complete: true, doneCount: 4 });

    // Dropping the only course makes the courses step open again.
    await db.course.updateMany({ where: { userId: user.id }, data: { status: "DROPPED" } });
    expect((await getSetupStatus(user.id, NOW)).next).toBe("courses");
  });

  it("hiding the card only affects that student (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    await db.institution.create({ data: { userId: bob.id, name: "Bob's University" } });

    await hideSetupCard(alice.id, NOW);
    expect((await getSetupStatus(alice.id, NOW)).hidden).toBe(true);
    const b = await getSetupStatus(bob.id, NOW);
    expect(b.hidden).toBe(false);
    // Alice's checklist never counts Bob's rows.
    expect((await getSetupStatus(alice.id, NOW)).items[0].done).toBe(false);
    expect(b.items[0].done).toBe(true);
  });
});
