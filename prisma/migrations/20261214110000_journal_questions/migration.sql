-- Open questions, Continue (Phase 4, H6).
-- AlterTable
ALTER TABLE "learning_activity" ADD COLUMN     "continuesId" TEXT,
ADD COLUMN     "questionAnswer" TEXT,
ADD COLUMN     "questionResolvedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "learning_activity_userId_questionResolvedAt_idx" ON "learning_activity"("userId", "questionResolvedAt");

-- CreateIndex
CREATE INDEX "learning_activity_continuesId_idx" ON "learning_activity"("continuesId");

-- AddForeignKey
ALTER TABLE "learning_activity" ADD CONSTRAINT "learning_activity_continuesId_fkey" FOREIGN KEY ("continuesId") REFERENCES "learning_activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A question can only be resolved if the entry has "What confused me", and
-- only a resolved question has an answer. An entry can't continue itself.
ALTER TABLE "learning_activity"
  ADD CONSTRAINT "learning_activity_resolved_needs_question" CHECK ("questionResolvedAt" IS NULL OR "confusedBy" IS NOT NULL),
  ADD CONSTRAINT "learning_activity_answer_needs_resolved" CHECK ("questionAnswer" IS NULL OR "questionResolvedAt" IS NOT NULL),
  ADD CONSTRAINT "learning_activity_continues_other" CHECK ("continuesId" IS NULL OR "continuesId" <> "id");
