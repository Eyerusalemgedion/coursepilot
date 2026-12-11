-- CreateTable
CREATE TABLE "stored_file" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stored_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_receipt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feePaymentId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stored_file_storageKey_key" ON "stored_file"("storageKey");

-- CreateIndex
CREATE INDEX "stored_file_userId_idx" ON "stored_file"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "fee_receipt_fileId_key" ON "fee_receipt"("fileId");

-- CreateIndex
CREATE INDEX "fee_receipt_feePaymentId_idx" ON "fee_receipt"("feePaymentId");

-- CreateIndex
CREATE INDEX "fee_receipt_userId_idx" ON "fee_receipt"("userId");

-- AddForeignKey
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_receipt" ADD CONSTRAINT "fee_receipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_receipt" ADD CONSTRAINT "fee_receipt_feePaymentId_fkey" FOREIGN KEY ("feePaymentId") REFERENCES "fee_payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_receipt" ADD CONSTRAINT "fee_receipt_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "stored_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Sizes and hashes must be sensible.
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_size_positive" CHECK ("sizeBytes" > 0);
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_sha256_hex" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
