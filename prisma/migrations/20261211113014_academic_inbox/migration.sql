-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('MANUAL');

-- CreateEnum
CREATE TYPE "InboxCategory" AS ENUM ('GENERAL', 'DEPARTMENT', 'COURSE', 'ASSIGNMENT', 'EXAMINATION', 'TIMETABLE', 'MATERIAL', 'ADMINISTRATIVE', 'EVENT', 'DEADLINE');

-- CreateEnum
CREATE TYPE "Relevance" AS ENUM ('RELEVANT', 'NOT_RELEVANT', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "DecidedBy" AS ENUM ('SYSTEM', 'USER');

-- CreateEnum
CREATE TYPE "FactName" AS ENUM ('COURSE_CODE', 'AUDIENCE', 'YEAR_OF_STUDY', 'DATE', 'CATEGORY');

-- CreateEnum
CREATE TYPE "FactProvenance" AS ENUM ('STATED', 'INFERRED', 'USER');

-- CreateTable
CREATE TABLE "source_message" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "sourceLabel" TEXT,
    "originalUrl" TEXT,
    "text" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contentHash" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "source_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "InboxCategory" NOT NULL DEFAULT 'GENERAL',
    "categorySetBy" "DecidedBy" NOT NULL DEFAULT 'SYSTEM',
    "relevance" "Relevance" NOT NULL DEFAULT 'NEEDS_REVIEW',
    "relevanceSetBy" "DecidedBy" NOT NULL DEFAULT 'SYSTEM',
    "relevanceReasons" JSONB NOT NULL DEFAULT '[]',
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "readAt" TIMESTAMP(3),
    "savedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_fact" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "name" "FactName" NOT NULL,
    "value" TEXT NOT NULL,
    "provenance" "FactProvenance" NOT NULL,
    "evidence" TEXT,
    "extractor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_fact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_course" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "setBy" "DecidedBy" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_course_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "source_message_userId_contentHash_idx" ON "source_message"("userId", "contentHash");

-- CreateIndex
CREATE INDEX "source_message_announcementId_idx" ON "source_message"("announcementId");

-- CreateIndex
CREATE INDEX "announcement_userId_relevance_publishedAt_idx" ON "announcement"("userId", "relevance", "publishedAt" DESC);

-- CreateIndex
CREATE INDEX "announcement_userId_savedAt_idx" ON "announcement"("userId", "savedAt");

-- CreateIndex
CREATE INDEX "announcement_userId_readAt_idx" ON "announcement"("userId", "readAt");

-- CreateIndex
CREATE INDEX "announcement_fact_announcementId_idx" ON "announcement_fact"("announcementId");

-- CreateIndex
CREATE INDEX "announcement_fact_userId_idx" ON "announcement_fact"("userId");

-- CreateIndex
CREATE INDEX "announcement_course_userId_idx" ON "announcement_course"("userId");

-- CreateIndex
CREATE INDEX "announcement_course_courseId_idx" ON "announcement_course"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_course_announcementId_courseId_key" ON "announcement_course"("announcementId", "courseId");

-- AddForeignKey
ALTER TABLE "source_message" ADD CONSTRAINT "source_message_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_message" ADD CONSTRAINT "source_message_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement" ADD CONSTRAINT "announcement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_fact" ADD CONSTRAINT "announcement_fact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_fact" ADD CONSTRAINT "announcement_fact_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_course" ADD CONSTRAINT "announcement_course_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_course" ADD CONSTRAINT "announcement_course_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_course" ADD CONSTRAINT "announcement_course_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
