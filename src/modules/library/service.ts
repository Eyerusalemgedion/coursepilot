import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { ResourceType } from "@/generated/prisma/client";
import { removeStoredBytes } from "@/modules/files/service";
import { db } from "@/server/db";
import type { LinkTarget, ResourceInput } from "./schema";

// Library (Phase 3, L4). Ownership: every query filters by `userId`; writes use
// `{ id, userId }`; a resource is only linked to a space, course or topic that
// belongs to the same user, checked in the same transaction as the write.

export type ResourceWriteResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "target-not-found" };

const linkInclude = {
  learningSpace: { select: { id: true, title: true, icon: true, color: true } },
  course: { select: { id: true, title: true, code: true } },
  topic: { select: { id: true, name: true, learningSpace: { select: { id: true, title: true } }, course: { select: { id: true, title: true } } } },
} satisfies Prisma.ResourceLinkInclude;

export async function listResources(userId: string, filter: { type?: ResourceType; q?: string } = {}) {
  const q = filter.q?.trim();
  return db.resource.findMany({
    where: {
      userId,
      ...(filter.type ? { type: filter.type } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { author: { contains: q, mode: "insensitive" } },
              { domain: { contains: q, mode: "insensitive" } },
              { file: { originalName: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    include: { _count: { select: { links: true } }, file: { select: fileSelect } },
  });
}

/** What pages need to know about an uploaded file. Never the storage key. */
export const fileSelect = { id: true, originalName: true, mimeType: true, sizeBytes: true } satisfies Prisma.StoredFileSelect;

/** How many entries of each type, for the filter tabs. */
export async function countResourcesByType(userId: string) {
  const rows = await db.resource.groupBy({ by: ["type"], where: { userId }, _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.type, r._count._all])) as Partial<Record<ResourceType, number>>;
}

export async function getResource(userId: string, id: string) {
  return db.resource.findFirst({
    where: { id, userId },
    include: { links: { where: { userId }, orderBy: { createdAt: "asc" }, include: linkInclude }, file: { select: fileSelect } },
  });
}

/** Confirms a link target is the user's. Returns the column to set, or null. */
async function ownTarget(tx: Prisma.TransactionClient, userId: string, target: LinkTarget) {
  if (target.kind === "space") {
    return (await tx.learningSpace.count({ where: { id: target.id, userId } })) === 1 ? { learningSpaceId: target.id } : null;
  }
  if (target.kind === "course") {
    return (await tx.course.count({ where: { id: target.id, userId } })) === 1 ? { courseId: target.id } : null;
  }
  return (await tx.topic.count({ where: { id: target.id, userId } })) === 1 ? { topicId: target.id } : null;
}

/** Adds one link (the caller has checked the resource is the user's). Null if the target isn't the user's. */
export async function addLink(tx: Prisma.TransactionClient, userId: string, resourceId: string, target: LinkTarget) {
  const column = await ownTarget(tx, userId, target);
  if (!column) return null;
  const existing = await tx.resourceLink.findFirst({ where: { resourceId, ...column }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  const link = await tx.resourceLink.create({ data: { userId, resourceId, ...column }, select: { id: true } });
  return { id: link.id, created: true };
}

/**
 * Creates the entry and its links together: if any link target isn't the
 * user's, nothing is saved. With `activityId` (a note written from a journal
 * entry, H4) the new entry is also attached to that journal entry, which must
 * be the user's too.
 */
export async function createResource(userId: string, input: ResourceInput, targets: LinkTarget[] = [], opts: { activityId?: string } = {}): Promise<ResourceWriteResult> {
  return db.$transaction(async (tx) => {
    const row = await tx.resource.create({ data: { ...input, userId }, select: { id: true } });
    for (const target of targets) {
      if (!(await addLink(tx, userId, row.id, target))) throw new TargetNotFound();
    }
    if (opts.activityId) {
      if ((await tx.learningActivity.count({ where: { id: opts.activityId, userId } })) !== 1) throw new TargetNotFound();
      await tx.activityResource.create({ data: { userId, activityId: opts.activityId, resourceId: row.id } });
    }
    return { ok: true as const, id: row.id };
  }).catch((error) => {
    if (error instanceof TargetNotFound) return { ok: false as const, reason: "target-not-found" as const };
    throw error;
  });
}

export class TargetNotFound extends Error {}

/** Edits a typed entry. Uploaded files are edited with updateFileDetails and never change type. */
export async function updateResource(userId: string, id: string, input: ResourceInput): Promise<ResourceWriteResult> {
  const { count } = await db.resource.updateMany({ where: { id, userId, type: { not: "FILE" } }, data: input });
  return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
}

/**
 * Deletes the entry and its links. Spaces, courses and topics are untouched.
 * For an uploaded file, the stored file goes too: its row first (which removes
 * the entry by cascade), then the bytes. This is the only place a Library file
 * is deleted, and only because the student asked.
 */
export async function deleteResource(userId: string, id: string) {
  const row = await db.resource.findFirst({ where: { id, userId }, select: { id: true, file: { select: { id: true, storageKey: true } } } });
  if (!row) return false;
  if (row.file) {
    const { count } = await db.storedFile.deleteMany({ where: { id: row.file.id, userId } });
    await removeStoredBytes(count === 1 ? [row.file.storageKey] : []);
    return count === 1;
  }
  const { count } = await db.resource.deleteMany({ where: { id: row.id, userId } });
  return count === 1;
}

export async function linkResource(userId: string, resourceId: string, target: LinkTarget): Promise<ResourceWriteResult & { link?: { id: string; created: boolean } }> {
  try {
    return await db.$transaction(async (tx) => {
      const resource = await tx.resource.findFirst({ where: { id: resourceId, userId }, select: { id: true } });
      if (!resource) return { ok: false as const, reason: "not-found" as const };
      const link = await addLink(tx, userId, resource.id, target);
      if (!link) return { ok: false as const, reason: "target-not-found" as const };
      await tx.resource.update({ where: { id: resource.id }, data: { updatedAt: new Date() } });
      return { ok: true as const, id: resource.id, link };
    });
  } catch (error) {
    // Linked twice at the same moment: the unique index kept one link.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: true, id: resourceId };
    throw error;
  }
}

/** Removes one link. Returns the resource it belonged to, or null if it isn't the user's. */
export async function unlinkResource(userId: string, linkId: string) {
  const link = await db.resourceLink.findFirst({ where: { id: linkId, userId }, select: { id: true, resourceId: true } });
  if (!link) return null;
  await db.resourceLink.deleteMany({ where: { id: link.id, userId } });
  return link.resourceId;
}

/**
 * Resources for a space or course page: linked to it directly, or to one of
 * its topics. `via` names the topics a resource came through.
 */
export async function listResourcesFor(userId: string, scope: { kind: "space" | "course"; id: string }) {
  const direct = scope.kind === "space" ? { learningSpaceId: scope.id } : { courseId: scope.id };
  const viaTopic = scope.kind === "space" ? { topic: { learningSpaceId: scope.id, userId } } : { topic: { courseId: scope.id, userId } };
  const links = await db.resourceLink.findMany({
    where: { userId, OR: [direct, viaTopic], resource: { userId } },
    orderBy: { createdAt: "desc" },
    select: { resource: { include: { file: { select: fileSelect } } }, topic: { select: { name: true } } },
  });
  const byId = new Map<string, { resource: (typeof links)[number]["resource"]; via: string[]; direct: boolean }>();
  for (const l of links) {
    const entry = byId.get(l.resource.id) ?? { resource: l.resource, via: [], direct: false };
    if (l.topic) entry.via.push(l.topic.name);
    else entry.direct = true;
    byId.set(l.resource.id, entry);
  }
  return [...byId.values()];
}

/** Everything a resource can be linked to, for the picker. Archived spaces are left out. */
export async function listLinkTargets(userId: string) {
  const [spaces, courses] = await Promise.all([
    db.learningSpace.findMany({
      where: { userId, archivedAt: null },
      orderBy: { title: "asc" },
      select: { id: true, title: true, topics: { where: { userId }, orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }], select: { id: true, name: true, parentId: true } } },
    }),
    db.course.findMany({
      where: { userId },
      orderBy: { title: "asc" },
      select: { id: true, title: true, code: true, topics: { where: { userId }, orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }], select: { id: true, name: true, parentId: true } } },
    }),
  ]);
  return { spaces, courses };
}
