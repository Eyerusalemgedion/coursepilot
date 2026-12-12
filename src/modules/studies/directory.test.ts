import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { addInstitutionFromDirectory, searchInstitutions } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function directory() {
  const aau = await db.institutionDirectoryEntry.create({
    data: { slug: "et-addis-ababa-university", name: "Addis Ababa University", shortName: "AAU", country: "Ethiopia", source: "test" },
  });
  const har = await db.institutionDirectoryEntry.create({
    data: { slug: "et-haramaya-university", name: "Haramaya University", aliases: ["Alemaya University"], country: "Ethiopia", source: "test" },
  });
  const old = await db.institutionDirectoryEntry.create({
    data: { slug: "et-retired", name: "Retired Addis College", country: "Ethiopia", source: "test", active: false },
  });
  return { aau, har, old };
}

describe("institution directory (ADR-030)", () => {
  it("finds directory entries by name, short name or alias, never retired ones", async () => {
    const user = await createTestUser("a@example.com");
    await directory();
    expect((await searchInstitutions(user.id, "aau")).directory.map((e) => e.name)).toEqual(["Addis Ababa University"]);
    expect((await searchInstitutions(user.id, "alemaya")).directory.map((e) => e.name)).toEqual(["Haramaya University"]);
    expect((await searchInstitutions(user.id, "addis")).directory.map((e) => e.name)).toEqual(["Addis Ababa University"]);
    expect(await searchInstitutions(user.id, "a")).toEqual({ mine: [], directory: [] });
  });

  it("adding an entry creates the student's own unverified row, once", async () => {
    const user = await createTestUser("b@example.com");
    const { aau, old } = await directory();
    const first = await addInstitutionFromDirectory(user.id, aau.id);
    const again = await addInstitutionFromDirectory(user.id, aau.id);
    expect(first.ok && again.ok && first.id === again.id).toBe(true);
    const rows = await db.institution.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Addis Ababa University", shortName: "AAU", country: "Ethiopia", directoryId: aau.id, verified: false });

    // Now it shows under "Your institutions", not under "Directory".
    const r = await searchInstitutions(user.id, "AAU");
    expect(r.mine.map((i) => i.name)).toEqual(["Addis Ababa University"]);
    expect(r.directory).toEqual([]);

    expect(await addInstitutionFromDirectory(user.id, old.id)).toEqual({ ok: false, reason: "not-found" });
    expect(await addInstitutionFromDirectory(user.id, "missing")).toEqual({ ok: false, reason: "not-found" });
  });

  it("keeps each student's rows private (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const { aau } = await directory();
    await addInstitutionFromDirectory(alice.id, aau.id);
    await db.institution.create({ data: { userId: alice.id, name: "Alice's Private Academy" } });

    // Bob still sees the directory entry, and none of Alice's rows.
    const r = await searchInstitutions(bob.id, "a");
    expect(r).toEqual({ mine: [], directory: [] });
    const bobSearch = await searchInstitutions(bob.id, "academy");
    expect(bobSearch.mine).toEqual([]);
    expect(bobSearch.directory).toEqual([]);
    expect((await searchInstitutions(bob.id, "AAU")).directory.map((e) => e.id)).toEqual([aau.id]);

    // Bob adding the same entry gets his own row.
    const bobRow = await addInstitutionFromDirectory(bob.id, aau.id);
    expect(bobRow.ok).toBe(true);
    expect(await db.institution.count({ where: { directoryId: aau.id } })).toBe(2);

    // Deleting a student's row leaves the shared entry alone.
    await db.institution.deleteMany({ where: { userId: alice.id } });
    expect(await db.institutionDirectoryEntry.count({ where: { id: aau.id } })).toBe(1);
  });
});
