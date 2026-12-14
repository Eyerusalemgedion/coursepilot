-- CreateEnum
CREATE TYPE "SuggestionRisk" AS ENUM ('LOW', 'NORMAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SuggestedActionKind" ADD VALUE 'CREATE_TOPIC';
ALTER TYPE "SuggestedActionKind" ADD VALUE 'LINK_RESOURCE_TOPIC';
ALTER TYPE "SuggestedActionKind" ADD VALUE 'LINK_ACTIVITY_TOPIC';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SuggestionStatus" ADD VALUE 'FAILED';
ALTER TYPE "SuggestionStatus" ADD VALUE 'UNDONE';

-- AlterTable
ALTER TABLE "suggested_action" ADD COLUMN     "autoRun" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "courseId" TEXT,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "executedAt" TIMESTAMP(3),
ADD COLUMN     "learningSpaceId" TEXT,
ADD COLUMN     "resourceId" TEXT,
ADD COLUMN     "riskLevel" "SuggestionRisk" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "undoneAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "suggested_action_resourceId_idx" ON "suggested_action"("resourceId");

-- CreateIndex
CREATE INDEX "suggested_action_learningSpaceId_idx" ON "suggested_action"("learningSpaceId");

-- CreateIndex
CREATE INDEX "suggested_action_courseId_idx" ON "suggested_action"("courseId");

-- AddForeignKey
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_learningSpaceId_fkey" FOREIGN KEY ("learningSpaceId") REFERENCES "learning_space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only link additions may be LOW risk (the only kind that may run without asking, ADR-044).
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_risk_check"
  CHECK ("riskLevel" = 'NORMAL' OR "kind" IN ('LINK_RESOURCE_TOPIC', 'LINK_ACTIVITY_TOPIC'));
-- Only LOW-risk suggestions can have run automatically.
ALTER TABLE "suggested_action" ADD CONSTRAINT "suggested_action_auto_check"
  CHECK ("autoRun" = false OR "riskLevel" = 'LOW');
