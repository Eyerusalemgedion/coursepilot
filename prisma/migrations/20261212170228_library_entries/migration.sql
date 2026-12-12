-- CreateEnum
CREATE TYPE "ResourceType" AS ENUM ('LINK', 'YOUTUBE', 'BOOK', 'COURSE', 'NOTE', 'OTHER');

-- CreateTable
CREATE TABLE "resource" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ResourceType" NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "domain" TEXT,
    "youtubeId" TEXT,
    "author" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_link" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "learningSpaceId" TEXT,
    "courseId" TEXT,
    "topicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_link_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "resource_userId_type_idx" ON "resource"("userId", "type");

-- CreateIndex
CREATE INDEX "resource_userId_updatedAt_idx" ON "resource"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "resource_link_learningSpaceId_idx" ON "resource_link"("learningSpaceId");

-- CreateIndex
CREATE INDEX "resource_link_courseId_idx" ON "resource_link"("courseId");

-- CreateIndex
CREATE INDEX "resource_link_topicId_idx" ON "resource_link"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "resource_link_resourceId_learningSpaceId_key" ON "resource_link"("resourceId", "learningSpaceId");

-- CreateIndex
CREATE UNIQUE INDEX "resource_link_resourceId_courseId_key" ON "resource_link"("resourceId", "courseId");

-- CreateIndex
CREATE UNIQUE INDEX "resource_link_resourceId_topicId_key" ON "resource_link"("resourceId", "topicId");

-- AddForeignKey
ALTER TABLE "resource" ADD CONSTRAINT "resource_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_link" ADD CONSTRAINT "resource_link_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_link" ADD CONSTRAINT "resource_link_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_link" ADD CONSTRAINT "resource_link_learningSpaceId_fkey" FOREIGN KEY ("learningSpaceId") REFERENCES "learning_space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_link" ADD CONSTRAINT "resource_link_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_link" ADD CONSTRAINT "resource_link_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written checks (Prisma can't express these).
ALTER TABLE "resource_link" ADD CONSTRAINT "resource_link_one_target"
  CHECK (num_nonnulls("learningSpaceId", "courseId", "topicId") = 1);
ALTER TABLE "resource" ADD CONSTRAINT "resource_title_not_blank" CHECK (btrim("title") <> '');
ALTER TABLE "resource" ADD CONSTRAINT "resource_url_is_web"
  CHECK ("url" IS NULL OR "url" ~* '^https?://');
ALTER TABLE "resource" ADD CONSTRAINT "resource_youtube_id"
  CHECK ("youtubeId" IS NULL OR ("type" = 'YOUTUBE' AND "youtubeId" ~ '^[A-Za-z0-9_-]{11}$'));
