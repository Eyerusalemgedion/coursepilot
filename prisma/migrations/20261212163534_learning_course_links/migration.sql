-- AlterTable
ALTER TABLE "topic" ADD COLUMN     "courseId" TEXT;

-- CreateTable
CREATE TABLE "space_course" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "learningSpaceId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "space_course_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "space_course_courseId_idx" ON "space_course"("courseId");

-- CreateIndex
CREATE INDEX "space_course_userId_idx" ON "space_course"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "space_course_learningSpaceId_courseId_key" ON "space_course"("learningSpaceId", "courseId");

-- CreateIndex
CREATE INDEX "topic_courseId_parentId_idx" ON "topic"("courseId", "parentId");

-- AddForeignKey
ALTER TABLE "topic" ADD CONSTRAINT "topic_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_course" ADD CONSTRAINT "space_course_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_course" ADD CONSTRAINT "space_course_learningSpaceId_fkey" FOREIGN KEY ("learningSpaceId") REFERENCES "learning_space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_course" ADD CONSTRAINT "space_course_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written (Prisma can't express these).
-- A topic belongs to exactly one place: a space or a course.
ALTER TABLE "topic" ADD CONSTRAINT "topic_one_owner" CHECK (num_nonnulls("learningSpaceId", "courseId") = 1);
-- Names stay unique per parent, ignoring case, now within a space or a course.
DROP INDEX "topic_space_parent_name_key";
CREATE UNIQUE INDEX "topic_owner_parent_name_key" ON "topic"
  (COALESCE("learningSpaceId", ''), COALESCE("courseId", ''), COALESCE("parentId", ''), lower(btrim("name")));
