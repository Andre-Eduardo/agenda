-- CreateEnum
CREATE TYPE "financial_category_kind" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "card_receivable_status" AS ENUM ('PENDING', 'SETTLED', 'CANCELED');

-- CreateEnum
CREATE TYPE "payout_rule_kind" AS ENUM ('PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "payout_basis" AS ENUM ('GROSS', 'NET');

-- CreateEnum
CREATE TYPE "professional_payout_status" AS ENUM ('CLOSED', 'CANCELED');

-- AlterEnum
ALTER TYPE "account_movement_category" ADD VALUE 'FEE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "financial_entry_origin_type" ADD VALUE 'EXPENSE';
ALTER TYPE "financial_entry_origin_type" ADD VALUE 'PACKAGE_SALE';
ALTER TYPE "financial_entry_origin_type" ADD VALUE 'PATIENT_SUBSCRIPTION';
ALTER TYPE "financial_entry_origin_type" ADD VALUE 'PAYOUT';
ALTER TYPE "financial_entry_origin_type" ADD VALUE 'INSURANCE_CLAIM';
ALTER TYPE "financial_entry_origin_type" ADD VALUE 'OTHER_INCOME';

-- AlterTable
ALTER TABLE "financial_entry" ADD COLUMN     "canceled_at" TIMESTAMP(3),
ADD COLUMN     "category_id" UUID,
ADD COLUMN     "counterparty" VARCHAR(255),
ADD COLUMN     "due_date" TIMESTAMP(3),
ADD COLUMN     "notes" VARCHAR(1000),
ADD COLUMN     "origin_id" UUID,
ADD COLUMN     "series_count" INTEGER,
ADD COLUMN     "series_id" UUID,
ADD COLUMN     "series_number" INTEGER;

-- CreateTable
CREATE TABLE "financial_category" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "kind" "financial_category_kind" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_fee_rule" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "payment_method" "payment_method" NOT NULL,
    "installments" INTEGER NOT NULL DEFAULT 1,
    "fee_bps" INTEGER NOT NULL,
    "settlement_days" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "card_fee_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_receivable" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "payment_movement_id" UUID NOT NULL,
    "payment_method" "payment_method" NOT NULL,
    "installment_number" INTEGER NOT NULL,
    "installment_count" INTEGER NOT NULL,
    "gross_cents" INTEGER NOT NULL,
    "fee_cents" INTEGER NOT NULL,
    "net_cents" INTEGER NOT NULL,
    "expected_at" TIMESTAMP(3) NOT NULL,
    "status" "card_receivable_status" NOT NULL DEFAULT 'PENDING',
    "settled_at" TIMESTAMP(3),
    "destination_account_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "card_receivable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_rule" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "procedure_id" UUID,
    "insurance_plan_id" UUID,
    "kind" "payout_rule_kind" NOT NULL,
    "percent_bps" INTEGER,
    "fixed_cents" INTEGER,
    "basis" "payout_basis" NOT NULL DEFAULT 'GROSS',
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payout_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "professional_payout" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "period" VARCHAR(7) NOT NULL,
    "status" "professional_payout_status" NOT NULL DEFAULT 'CLOSED',
    "total_cents" INTEGER NOT NULL,
    "entry_id" UUID,
    "closed_by_member_id" UUID NOT NULL,
    "closed_at" TIMESTAMP(3) NOT NULL,
    "canceled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "professional_payout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_item" (
    "id" UUID NOT NULL,
    "payout_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "base_cents" INTEGER NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "rule_summary" VARCHAR(120) NOT NULL,

    CONSTRAINT "payout_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "financial_category_clinic_id_kind_name_key" ON "financial_category"("clinic_id", "kind", "name");

-- CreateIndex
CREATE UNIQUE INDEX "card_fee_rule_account_id_payment_method_installments_key" ON "card_fee_rule"("account_id", "payment_method", "installments");

-- CreateIndex
CREATE INDEX "card_receivable_clinic_status_expected_idx" ON "card_receivable"("clinic_id", "status", "expected_at");

-- CreateIndex
CREATE INDEX "card_receivable_payment_movement_idx" ON "card_receivable"("payment_movement_id");

-- CreateIndex
CREATE INDEX "payout_rule_clinic_member_idx" ON "payout_rule"("clinic_id", "member_id");

-- CreateIndex
CREATE INDEX "professional_payout_clinic_period_idx" ON "professional_payout"("clinic_id", "period");

-- CreateIndex
CREATE INDEX "payout_item_payout_idx" ON "payout_item"("payout_id");

-- CreateIndex
CREATE INDEX "financial_entry_clinic_due_idx" ON "financial_entry"("clinic_id", "due_date");

-- CreateIndex
CREATE INDEX "financial_entry_origin_idx" ON "financial_entry"("origin_type", "origin_id");

-- AddForeignKey
ALTER TABLE "financial_entry" ADD CONSTRAINT "financial_entry_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_category" ADD CONSTRAINT "financial_category_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_fee_rule" ADD CONSTRAINT "card_fee_rule_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_fee_rule" ADD CONSTRAINT "card_fee_rule_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_receivable" ADD CONSTRAINT "card_receivable_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_receivable" ADD CONSTRAINT "card_receivable_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_receivable" ADD CONSTRAINT "card_receivable_payment_movement_id_fkey" FOREIGN KEY ("payment_movement_id") REFERENCES "account_movement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_rule" ADD CONSTRAINT "payout_rule_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_rule" ADD CONSTRAINT "payout_rule_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "clinic_member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_payout" ADD CONSTRAINT "professional_payout_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_payout" ADD CONSTRAINT "professional_payout_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "clinic_member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_item" ADD CONSTRAINT "payout_item_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "professional_payout"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Uma regra de repasse por membro, procedimento e convênio (nulos contam como iguais).
CREATE UNIQUE INDEX "payout_rule_scope_key" ON "payout_rule"("member_id", COALESCE("procedure_id", '00000000-0000-0000-0000-000000000000'::uuid), COALESCE("insurance_plan_id", '00000000-0000-0000-0000-000000000000'::uuid));

-- Um fechamento válido por profissional e mês.
CREATE UNIQUE INDEX "professional_payout_member_period_key" ON "professional_payout"("member_id", "period") WHERE "status" = 'CLOSED';

ALTER TABLE "card_fee_rule" ADD CONSTRAINT "card_fee_rule_values_check" CHECK ("fee_bps" BETWEEN 0 AND 10000 AND "settlement_days" >= 0 AND "installments" BETWEEN 1 AND 24);
