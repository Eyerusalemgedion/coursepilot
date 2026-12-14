-- CreateEnum
CREATE TYPE "AIFeature" AS ENUM ('CONNECTION_CHECK');

-- CreateEnum
CREATE TYPE "AIRequestStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'REFUSED', 'TRUNCATED', 'FAILED');

-- AlterTable
ALTER TABLE "profile" ADD COLUMN     "aiEnabledAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ai_request" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feature" "AIFeature" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "answeredBy" TEXT,
    "status" "AIRequestStatus" NOT NULL DEFAULT 'PENDING',
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "costMicros" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ai_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_request_userId_createdAt_idx" ON "ai_request"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_request_createdAt_idx" ON "ai_request"("createdAt");

-- AddForeignKey
ALTER TABLE "ai_request" ADD CONSTRAINT "ai_request_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Usage numbers can never be negative (written by hand; Prisma can't express CHECKs).
ALTER TABLE "ai_request" ADD CONSTRAINT "ai_request_counts_check" CHECK (
  "inputTokens" >= 0 AND "outputTokens" >= 0 AND "cacheReadTokens" >= 0
  AND "cacheWriteTokens" >= 0 AND "costMicros" >= 0
);
