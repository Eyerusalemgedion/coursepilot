-- CreateEnum
CREATE TYPE "RelevanceTrigger" AS ENUM ('COURSES_CHANGED', 'STUDIES_CHANGED', 'TERMS_CHANGED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FactName" ADD VALUE 'FACULTY';
ALTER TYPE "FactName" ADD VALUE 'COHORT';
ALTER TYPE "FactName" ADD VALUE 'TERM';

-- AlterTable
ALTER TABLE "announcement" ADD COLUMN     "sourceRelevance" JSONB,
ADD COLUMN     "unlinkedCourseIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "announcement_relevance_change" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "fromRelevance" "Relevance" NOT NULL,
    "toRelevance" "Relevance" NOT NULL,
    "trigger" "RelevanceTrigger" NOT NULL,
    "reasons" JSONB NOT NULL,
    "noticedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_relevance_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "announcement_relevance_change_userId_noticedAt_idx" ON "announcement_relevance_change"("userId", "noticedAt");

-- CreateIndex
CREATE INDEX "announcement_relevance_change_announcementId_idx" ON "announcement_relevance_change"("announcementId");

-- AddForeignKey
ALTER TABLE "announcement_relevance_change" ADD CONSTRAINT "announcement_relevance_change_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_relevance_change" ADD CONSTRAINT "announcement_relevance_change_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

