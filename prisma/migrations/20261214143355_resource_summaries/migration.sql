-- AlterEnum
ALTER TYPE "AIFeature" ADD VALUE 'RESOURCE_SUMMARY';

-- CreateTable
CREATE TABLE "resource_summary" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "keyPoints" JSONB NOT NULL,
    "droppedPoints" INTEGER NOT NULL DEFAULT 0,
    "sourceHash" TEXT NOT NULL,
    "partial" BOOLEAN NOT NULL DEFAULT false,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_summary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "resource_summary_resourceId_key" ON "resource_summary"("resourceId");

-- CreateIndex
CREATE INDEX "resource_summary_userId_idx" ON "resource_summary"("userId");

-- AddForeignKey
ALTER TABLE "resource_summary" ADD CONSTRAINT "resource_summary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_summary" ADD CONSTRAINT "resource_summary_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
