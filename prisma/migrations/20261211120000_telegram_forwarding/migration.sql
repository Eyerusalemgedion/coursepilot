-- AlterEnum
ALTER TYPE "SourceKind" ADD VALUE 'TELEGRAM_FORWARD';

-- AlterTable
ALTER TABLE "source_message" ADD COLUMN     "attachments" JSONB,
ADD COLUMN     "externalId" TEXT;

-- CreateTable
CREATE TABLE "telegram_link" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "telegramUserId" TEXT NOT NULL,
    "username" TEXT,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_link_code" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_link_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_userId_key" ON "telegram_link"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_telegramUserId_key" ON "telegram_link"("telegramUserId");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_code_userId_key" ON "telegram_link_code"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_link_code_codeHash_key" ON "telegram_link_code"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "source_message_userId_kind_externalId_key" ON "source_message"("userId", "kind", "externalId");

-- AddForeignKey
ALTER TABLE "telegram_link" ADD CONSTRAINT "telegram_link_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "telegram_link_code" ADD CONSTRAINT "telegram_link_code_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

