-- CreateEnum
CREATE TYPE "SuggestedActionKind" AS ENUM ('ADD_TASK', 'ADD_ASSIGNMENT', 'ADD_EXAM');

-- CreateEnum
CREATE TYPE "SuggestionStatus" AS ENUM ('PROPOSED', 'ACCEPTED', 'DISMISSED');

-- CreateTable
CREATE TABLE "suggested_action" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "announcementId" TEXT,
    "kind" "SuggestedActionKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "proposedBy" TEXT NOT NULL,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'PROPOSED',
    "decidedAt" TIMESTAMP(3),
    "resultType" TEXT,
    "resultId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suggested_action_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "suggested_action_userId_status_idx" ON "suggested_action"("userId", "status");

-- CreateIndex
CREATE INDEX "suggested_action_announcementId_idx" ON "suggested_action"("announcementId");

-- AddForeignKey
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

