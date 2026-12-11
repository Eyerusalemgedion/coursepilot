-- CreateEnum
CREATE TYPE "FeeKind" AS ENUM ('TUITION', 'REGISTRATION', 'EXAM', 'LIBRARY', 'ACCOMMODATION', 'OTHER');

-- CreateEnum
CREATE TYPE "FeePaymentKind" AS ENUM ('PAYMENT', 'DISCOUNT', 'REFUND');

-- AlterTable
ALTER TABLE "reminder" ADD COLUMN     "feeItemId" TEXT;

-- CreateTable
CREATE TABLE "fee_item" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "termId" TEXT,
    "academicYearId" TEXT,
    "label" TEXT NOT NULL,
    "kind" "FeeKind" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "dueDate" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feeItemId" TEXT NOT NULL,
    "kind" "FeePaymentKind" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paidOn" DATE NOT NULL,
    "method" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fee_item_userId_dueDate_idx" ON "fee_item"("userId", "dueDate");

-- CreateIndex
CREATE INDEX "fee_payment_feeItemId_idx" ON "fee_payment"("feeItemId");

-- CreateIndex
CREATE INDEX "fee_payment_userId_idx" ON "fee_payment"("userId");

-- CreateIndex
CREATE INDEX "reminder_feeItemId_idx" ON "reminder"("feeItemId");

-- AddForeignKey
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_feeItemId_fkey" FOREIGN KEY ("feeItemId") REFERENCES "fee_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_item" ADD CONSTRAINT "fee_item_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_item" ADD CONSTRAINT "fee_item_termId_fkey" FOREIGN KEY ("termId") REFERENCES "term"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_item" ADD CONSTRAINT "fee_item_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "academic_year"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payment" ADD CONSTRAINT "fee_payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payment" ADD CONSTRAINT "fee_payment_feeItemId_fkey" FOREIGN KEY ("feeItemId") REFERENCES "fee_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Amounts are positive; the payment kind says which way the money went (ADR-031).
ALTER TABLE "fee_item" ADD CONSTRAINT "fee_item_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "fee_payment" ADD CONSTRAINT "fee_payment_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "fee_item" ADD CONSTRAINT "fee_item_currency_code" CHECK ("currency" ~ '^[A-Z]{3}$');

-- A reminder now points at exactly one of four things.
ALTER TABLE "reminder" DROP CONSTRAINT "reminder_exactly_one_target";
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_exactly_one_target"
  CHECK (num_nonnulls("assignmentId", "assessmentId", "taskId", "feeItemId") = 1);
