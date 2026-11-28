-- CreateEnum
CREATE TYPE "cashier_status" AS ENUM ('OPEN', 'CLOSED', 'RECONCILED', 'DIVERGENT');

-- AlterEnum
ALTER TYPE "account_movement_category" ADD VALUE 'OPENING_FLOAT';
ALTER TYPE "account_movement_category" ADD VALUE 'REINFORCEMENT';
ALTER TYPE "account_movement_category" ADD VALUE 'WITHDRAWAL';
ALTER TYPE "account_movement_category" ADD VALUE 'TRANSFER';

-- DropForeignKey
ALTER TABLE "account_movement" DROP CONSTRAINT "account_movement_entry_id_fkey";

-- AlterTable
ALTER TABLE "account_movement" ADD COLUMN     "cashier_id" UUID,
ALTER COLUMN "entry_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "clinic" ADD COLUMN     "cashier_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "cashier" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "operator_member_id" UUID NOT NULL,
    "cash_account_id" UUID NOT NULL,
    "status" "cashier_status" NOT NULL,
    "business_date" VARCHAR(10) NOT NULL,
    "opening_float_cents" INTEGER NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),
    "closed_by_member_id" UUID,
    "closing_note" VARCHAR(500),
    "reconciled_at" TIMESTAMP(3),
    "reconciled_by_member_id" UUID,
    "reconciliation_note" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cashier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cashier_closing_line" (
    "id" UUID NOT NULL,
    "cashier_id" UUID NOT NULL,
    "payment_method" "payment_method" NOT NULL,
    "expected_cents" INTEGER NOT NULL,
    "declared_cents" INTEGER NOT NULL,

    CONSTRAINT "cashier_closing_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cashier_clinic_business_date_idx" ON "cashier"("clinic_id", "business_date");

-- CreateIndex
CREATE INDEX "cashier_operator_status_idx" ON "cashier"("operator_member_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "cashier_closing_line_cashier_id_payment_method_key" ON "cashier_closing_line"("cashier_id", "payment_method");

-- CreateIndex
CREATE INDEX "account_movement_cashier_idx" ON "account_movement"("cashier_id");

-- AddForeignKey
ALTER TABLE "account_movement" ADD CONSTRAINT "account_movement_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "financial_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_movement" ADD CONSTRAINT "account_movement_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "cashier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier" ADD CONSTRAINT "cashier_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier" ADD CONSTRAINT "cashier_operator_member_id_fkey" FOREIGN KEY ("operator_member_id") REFERENCES "clinic_member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier" ADD CONSTRAINT "cashier_closed_by_member_id_fkey" FOREIGN KEY ("closed_by_member_id") REFERENCES "clinic_member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier" ADD CONSTRAINT "cashier_reconciled_by_member_id_fkey" FOREIGN KEY ("reconciled_by_member_id") REFERENCES "clinic_member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cashier_closing_line" ADD CONSTRAINT "cashier_closing_line_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "cashier"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Cashier module: on for clinics (like reception), off for solo accounts.
UPDATE "clinic" SET "cashier_enabled" = TRUE WHERE "account_type" = 'CLINIC';

-- One open cashier per operator.
CREATE UNIQUE INDEX "cashier_one_open_per_operator_key" ON "cashier"("operator_member_id") WHERE "status" = 'OPEN';

ALTER TABLE "cashier" ADD CONSTRAINT "cashier_opening_float_non_negative" CHECK ("opening_float_cents" >= 0);
