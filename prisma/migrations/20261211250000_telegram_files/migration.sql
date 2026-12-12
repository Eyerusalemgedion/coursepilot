-- CreateEnum
CREATE TYPE "SourceFileStatus" AS ENUM ('PENDING', 'SAVED', 'TOO_LARGE', 'UNSUPPORTED', 'FAILED');

-- CreateTable
CREATE TABLE "source_file" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceMessageId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "status" "SourceFileStatus" NOT NULL DEFAULT 'PENDING',
    "fileId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "source_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "source_file_fileId_key" ON "source_file"("fileId");

-- CreateIndex
CREATE INDEX "source_file_userId_idx" ON "source_file"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "source_file_sourceMessageId_position_key" ON "source_file"("sourceMessageId", "position");

-- AddForeignKey
ALTER TABLE "source_file" ADD CONSTRAINT "source_file_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_file" ADD CONSTRAINT "source_file_sourceMessageId_fkey" FOREIGN KEY ("sourceMessageId") REFERENCES "source_message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_file" ADD CONSTRAINT "source_file_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "stored_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;

