-- CreateEnum
CREATE TYPE "FileTextStatus" AS ENUM ('NOT_READ', 'READ', 'NO_TEXT', 'FAILED');

-- AlterEnum
ALTER TYPE "RelevanceTrigger" ADD VALUE 'FILE_READ';

-- AlterTable
ALTER TABLE "source_file" ADD COLUMN     "extractedText" TEXT,
ADD COLUMN     "textStatus" "FileTextStatus" NOT NULL DEFAULT 'NOT_READ';

