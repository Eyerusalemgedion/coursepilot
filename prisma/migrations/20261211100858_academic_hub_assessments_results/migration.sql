-- CreateEnum
CREATE TYPE "Origin" AS ENUM ('USER', 'AI');

-- CreateEnum
CREATE TYPE "AssessmentKind" AS ENUM ('EXAM', 'QUIZ', 'PROJECT', 'OTHER');

-- CreateTable
CREATE TABLE "assessment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "AssessmentKind" NOT NULL DEFAULT 'EXAM',
    "scheduledAt" TIMESTAMP(3),
    "location" TEXT,
    "weight" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_result" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "score" DECIMAL(7,2),
    "maxScore" DECIMAL(7,2),
    "grade" TEXT,
    "feedback" TEXT,
    "origin" "Origin" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assessment_result_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assessment_userId_scheduledAt_idx" ON "assessment"("userId", "scheduledAt");

-- CreateIndex
CREATE INDEX "assessment_courseId_idx" ON "assessment"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_result_assessmentId_key" ON "assessment_result"("assessmentId");

-- CreateIndex
CREATE INDEX "assessment_result_userId_idx" ON "assessment_result"("userId");

-- AddForeignKey
ALTER TABLE "assessment" ADD CONSTRAINT "assessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment" ADD CONSTRAINT "assessment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_result" ADD CONSTRAINT "assessment_result_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_result" ADD CONSTRAINT "assessment_result_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
