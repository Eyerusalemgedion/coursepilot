-- CreateEnum
CREATE TYPE "Understanding" AS ENUM ('ENCOUNTERED', 'STUDYING', 'PRACTICED', 'DEMONSTRATED', 'NEEDS_REVIEW');

-- CreateTable
CREATE TABLE "topic" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "learningSpaceId" TEXT,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "understanding" "Understanding" NOT NULL DEFAULT 'ENCOUNTERED',
    "understandingUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "origin" "Origin" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "topic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "topic_learningSpaceId_parentId_idx" ON "topic"("learningSpaceId", "parentId");

-- CreateIndex
CREATE INDEX "topic_parentId_idx" ON "topic"("parentId");

-- CreateIndex
CREATE INDEX "topic_userId_understanding_idx" ON "topic"("userId", "understanding");

-- AddForeignKey
ALTER TABLE "topic" ADD CONSTRAINT "topic_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic" ADD CONSTRAINT "topic_learningSpaceId_fkey" FOREIGN KEY ("learningSpaceId") REFERENCES "learning_space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic" ADD CONSTRAINT "topic_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written (Prisma can't express these).
-- No two topics with the same name (ignoring case and outer spaces) under the
-- same parent in the same space. COALESCE makes top-level topics (parentId
-- NULL) clash with each other too, since NULLs never clash in a unique index.
CREATE UNIQUE INDEX "topic_space_parent_name_key" ON "topic"
  ("learningSpaceId", COALESCE("parentId", ''), lower(btrim("name")));
ALTER TABLE "topic" ADD CONSTRAINT "topic_name_not_blank" CHECK (btrim("name") <> '');
-- A topic is never its own parent.
ALTER TABLE "topic" ADD CONSTRAINT "topic_not_own_parent" CHECK ("parentId" IS NULL OR "parentId" <> "id");
