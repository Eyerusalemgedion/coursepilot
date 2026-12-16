-- CreateEnum
CREATE TYPE "AIProviderChoice" AS ENUM ('ANTHROPIC', 'GEMINI');

-- AlterTable
ALTER TABLE "profile" ADD COLUMN     "aiEnabledProvider" "AIProviderChoice",
ADD COLUMN     "aiProvider" "AIProviderChoice";
