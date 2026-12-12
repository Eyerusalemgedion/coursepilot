-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('OPEN', 'DONE', 'DROPPED');

-- CreateTable
CREATE TABLE "learning_space" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_space_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_goal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "learningSpaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "targetDate" DATE,
    "status" "GoalStatus" NOT NULL DEFAULT 'OPEN',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_goal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_space_userId_archivedAt_idx" ON "learning_space"("userId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "learning_space_userId_title_key" ON "learning_space"("userId", "title");

-- CreateIndex
CREATE INDEX "learning_goal_learningSpaceId_status_idx" ON "learning_goal"("learningSpaceId", "status");

-- CreateIndex
CREATE INDEX "learning_goal_userId_status_targetDate_idx" ON "learning_goal"("userId", "status", "targetDate");

-- AddForeignKey
ALTER TABLE "learning_space" ADD CONSTRAINT "learning_space_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_goal" ADD CONSTRAINT "learning_goal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_goal" ADD CONSTRAINT "learning_goal_learningSpaceId_fkey" FOREIGN KEY ("learningSpaceId") REFERENCES "learning_space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written checks (Prisma can't express these).
-- A done goal has a completion time; any other goal doesn't.
ALTER TABLE "learning_goal" ADD CONSTRAINT "learning_goal_completed_matches_status"
  CHECK (("status" = 'DONE') = ("completedAt" IS NOT NULL));
ALTER TABLE "learning_goal" ADD CONSTRAINT "learning_goal_title_not_blank" CHECK (btrim("title") <> '');
ALTER TABLE "learning_space" ADD CONSTRAINT "learning_space_title_not_blank" CHECK (btrim("title") <> '');
