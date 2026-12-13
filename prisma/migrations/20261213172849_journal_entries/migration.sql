-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('STUDIED', 'WATCHED', 'READ', 'ATTENDED', 'PRACTICED', 'CREATED', 'REVIEWED', 'QUESTIONED', 'ASSESSED');

-- CreateTable
CREATE TABLE "learning_activity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ActivityType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "hasTime" BOOLEAN NOT NULL DEFAULT false,
    "durationMinutes" INTEGER,
    "courseId" TEXT,
    "learningSpaceId" TEXT,
    "learned" TEXT,
    "practiced" TEXT,
    "confusedBy" TEXT,
    "nextSteps" TEXT,
    "origin" "Origin" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_topic" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_resource" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_resource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topic_understanding_change" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "from" "Understanding",
    "to" "Understanding" NOT NULL,
    "activityId" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_understanding_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_activity_userId_occurredAt_idx" ON "learning_activity"("userId", "occurredAt" DESC);

-- CreateIndex
CREATE INDEX "learning_activity_userId_courseId_idx" ON "learning_activity"("userId", "courseId");

-- CreateIndex
CREATE INDEX "learning_activity_userId_learningSpaceId_idx" ON "learning_activity"("userId", "learningSpaceId");

-- CreateIndex
CREATE INDEX "activity_topic_topicId_idx" ON "activity_topic"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "activity_topic_activityId_topicId_key" ON "activity_topic"("activityId", "topicId");

-- CreateIndex
CREATE INDEX "activity_resource_resourceId_idx" ON "activity_resource"("resourceId");

-- CreateIndex
CREATE UNIQUE INDEX "activity_resource_activityId_resourceId_key" ON "activity_resource"("activityId", "resourceId");

-- CreateIndex
CREATE INDEX "topic_understanding_change_topicId_changedAt_idx" ON "topic_understanding_change"("topicId", "changedAt");

-- CreateIndex
CREATE INDEX "topic_understanding_change_activityId_idx" ON "topic_understanding_change"("activityId");

-- AddForeignKey
ALTER TABLE "learning_activity" ADD CONSTRAINT "learning_activity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activity" ADD CONSTRAINT "learning_activity_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activity" ADD CONSTRAINT "learning_activity_learningSpaceId_fkey" FOREIGN KEY ("learningSpaceId") REFERENCES "learning_space"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_topic" ADD CONSTRAINT "activity_topic_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_topic" ADD CONSTRAINT "activity_topic_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "learning_activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_topic" ADD CONSTRAINT "activity_topic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_resource" ADD CONSTRAINT "activity_resource_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_resource" ADD CONSTRAINT "activity_resource_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "learning_activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_resource" ADD CONSTRAINT "activity_resource_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_understanding_change" ADD CONSTRAINT "topic_understanding_change_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_understanding_change" ADD CONSTRAINT "topic_understanding_change_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_understanding_change" ADD CONSTRAINT "topic_understanding_change_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "learning_activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written checks (Prisma can't express these).
ALTER TABLE "learning_activity" ADD CONSTRAINT "learning_activity_title_not_blank" CHECK (btrim("title") <> '');
ALTER TABLE "learning_activity" ADD CONSTRAINT "learning_activity_duration_range"
  CHECK ("durationMinutes" IS NULL OR "durationMinutes" BETWEEN 1 AND 1440);
ALTER TABLE "topic_understanding_change" ADD CONSTRAINT "topic_understanding_change_is_change"
  CHECK ("from" IS NULL OR "from" <> "to");

-- Start the understanding log: one row per existing topic with its current
-- level, dated when that level was last set. `from` is null because nothing
-- earlier was recorded. The id only has to be unique; one row per topic.
INSERT INTO "topic_understanding_change" ("id", "userId", "topicId", "from", "to", "activityId", "changedAt")
SELECT 'start_' || "id", "userId", "id", NULL, "understanding", NULL, "understandingUpdatedAt"
FROM "topic";
