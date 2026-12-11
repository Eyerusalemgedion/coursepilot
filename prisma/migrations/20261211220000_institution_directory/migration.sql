-- AlterTable
ALTER TABLE "institution" ADD COLUMN     "directoryId" TEXT;

-- CreateTable
CREATE TABLE "institution_directory_entry" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "country" TEXT NOT NULL,
    "website" TEXT,
    "source" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "institution_directory_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "institution_directory_entry_slug_key" ON "institution_directory_entry"("slug");

-- CreateIndex
CREATE INDEX "institution_directoryId_idx" ON "institution"("directoryId");

-- AddForeignKey
ALTER TABLE "institution" ADD CONSTRAINT "institution_directoryId_fkey" FOREIGN KEY ("directoryId") REFERENCES "institution_directory_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

