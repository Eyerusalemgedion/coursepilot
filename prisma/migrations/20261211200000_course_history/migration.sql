-- CreateEnum
CREATE TYPE "CourseChangeKind" AS ENUM ('ADDED', 'DROPPED', 'READDED', 'COMPLETED', 'STATUS_CHANGED', 'DETAILS_CHANGED');

-- CreateTable
CREATE TABLE "course_change" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "kind" "CourseChangeKind" NOT NULL,
    "effectiveOn" DATE NOT NULL,
    "fromStatus" "CourseStatus",
    "toStatus" "CourseStatus",
    "details" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "course_change_userId_courseId_effectiveOn_idx" ON "course_change"("userId", "courseId", "effectiveOn");

-- AddForeignKey
ALTER TABLE "course_change" ADD CONSTRAINT "course_change_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_change" ADD CONSTRAINT "course_change_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Back-fill: every existing course gets an ADDED entry dated the day it was
-- created, and dropped/completed courses get an entry for their current status
-- dated the day of their last update (the best date we have; marked in note).
INSERT INTO "course_change" ("id", "userId", "courseId", "kind", "effectiveOn", "toStatus", "note", "createdAt")
SELECT 'cc_' || md5(random()::text || c."id"), c."userId", c."id", 'ADDED', c."createdAt"::date, NULL, 'Recorded when course history was introduced.', now()
FROM "course" c;

INSERT INTO "course_change" ("id", "userId", "courseId", "kind", "effectiveOn", "toStatus", "note", "createdAt")
SELECT 'cc_' || md5(random()::text || c."id" || 'status'), c."userId", c."id",
       (CASE c."status" WHEN 'DROPPED' THEN 'DROPPED' ELSE 'COMPLETED' END)::"CourseChangeKind",
       c."updatedAt"::date, c."status", 'Date approximate: recorded when course history was introduced.', now()
FROM "course" c WHERE c."status" IN ('DROPPED', 'COMPLETED');
