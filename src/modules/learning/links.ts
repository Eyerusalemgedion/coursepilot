import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

// Links between Learning Spaces and courses (Phase 3, L3). A link only joins two
// rows that both belong to the user; both are checked inside one transaction.
// Removing a link never touches the space, the course or their contents.

export type LinkResult = { ok: true } | { ok: false; reason: "not-found" | "course-not-found" };

export async function listSpaceCourses(userId: string, spaceId: string) {
  const links = await db.spaceCourse.findMany({
    where: { userId, learningSpaceId: spaceId, course: { userId } },
    orderBy: { createdAt: "asc" },
    select: { course: { select: { id: true, title: true, code: true, status: true } } },
  });
  return links.map((l) => l.course);
}

export async function listCourseSpaces(userId: string, courseId: string) {
  const links = await db.spaceCourse.findMany({
    where: { userId, courseId, learningSpace: { userId } },
    orderBy: { createdAt: "asc" },
    select: { learningSpace: { select: { id: true, title: true, icon: true, color: true, archivedAt: true } } },
  });
  return links.map((l) => l.learningSpace);
}

export async function linkCourse(userId: string, spaceId: string, courseId: string): Promise<LinkResult> {
  try {
    return await db.$transaction(async (tx) => {
      const space = await tx.learningSpace.findFirst({ where: { id: spaceId, userId }, select: { id: true } });
      if (!space) return { ok: false as const, reason: "not-found" as const };
      const course = await tx.course.findFirst({ where: { id: courseId, userId }, select: { id: true } });
      if (!course) return { ok: false as const, reason: "course-not-found" as const };
      const existing = await tx.spaceCourse.findFirst({ where: { learningSpaceId: space.id, courseId: course.id }, select: { id: true } });
      if (!existing) await tx.spaceCourse.create({ data: { userId, learningSpaceId: space.id, courseId: course.id } });
      return { ok: true as const };
    });
  } catch (error) {
    // Linked twice at the same moment: the unique index kept one link, which is what we want.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: true };
    throw error;
  }
}

export async function unlinkCourse(userId: string, spaceId: string, courseId: string) {
  const { count } = await db.spaceCourse.deleteMany({ where: { userId, learningSpaceId: spaceId, courseId } });
  return count === 1;
}
