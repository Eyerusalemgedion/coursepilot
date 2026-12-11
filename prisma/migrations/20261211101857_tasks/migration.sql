-- CreateEnum
CREATE TYPE "TaskKind" AS ENUM ('TASK', 'STUDY_SESSION', 'EVENT');

-- CreateTable
CREATE TABLE "task" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "kind" "TaskKind" NOT NULL DEFAULT 'TASK',
    "dueAt" TIMESTAMP(3),
    "durationMinutes" INTEGER,
    "completedAt" TIMESTAMP(3),
    "courseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_userId_dueAt_idx" ON "task"("userId", "dueAt");

-- CreateIndex
CREATE INDEX "task_userId_completedAt_idx" ON "task"("userId", "completedAt");

-- CreateIndex
CREATE INDEX "task_courseId_idx" ON "task"("courseId");

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
