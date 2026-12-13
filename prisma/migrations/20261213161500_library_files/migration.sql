-- CreateEnum
CREATE TYPE "ResourceTextStatus" AS ENUM ('READING', 'READ', 'NO_TEXT', 'FAILED', 'NOT_READ');

-- AlterEnum
ALTER TYPE "ResourceType" ADD VALUE 'FILE';

-- AlterTable
ALTER TABLE "resource" ADD COLUMN     "extractedText" TEXT,
ADD COLUMN     "fileId" TEXT,
ADD COLUMN     "sourceFileId" TEXT,
ADD COLUMN     "textStatus" "ResourceTextStatus",
ADD COLUMN     "textUpdatedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "resource_fileId_key" ON "resource"("fileId");

-- CreateIndex
CREATE UNIQUE INDEX "resource_sourceFileId_key" ON "resource"("sourceFileId");

-- AddForeignKey
ALTER TABLE "resource" ADD CONSTRAINT "resource_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "stored_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource" ADD CONSTRAINT "resource_sourceFileId_fkey" FOREIGN KEY ("sourceFileId") REFERENCES "source_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written checks (Prisma can't express these). "type"::text avoids using
-- the enum value added above inside the same transaction.
-- A FILE entry always has its file and a text status; other entries have neither.
ALTER TABLE "resource" ADD CONSTRAINT "resource_file_matches_type"
  CHECK (("type"::text = 'FILE') = ("fileId" IS NOT NULL) AND ("type"::text = 'FILE') = ("textStatus" IS NOT NULL));
-- An uploaded file has no web address.
ALTER TABLE "resource" ADD CONSTRAINT "resource_file_no_url"
  CHECK ("type"::text <> 'FILE' OR "url" IS NULL);
-- Text is kept only when it was read.
ALTER TABLE "resource" ADD CONSTRAINT "resource_text_only_when_read"
  CHECK ("extractedText" IS NULL OR "textStatus" = 'READ');
