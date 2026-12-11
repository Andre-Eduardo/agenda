-- CreateEnum
CREATE TYPE "recovery_queue" AS ENUM ('NO_SHOW', 'OVERDUE_RETURN', 'UNCONFIRMED');

-- CreateEnum
CREATE TYPE "recovery_action_status" AS ENUM ('CONTACTED', 'SCHEDULED', 'DECLINED', 'NO_ANSWER');

-- CreateEnum
CREATE TYPE "recovery_channel" AS ENUM ('PHONE', 'WHATSAPP', 'SMS', 'EMAIL', 'IN_PERSON');

-- AlterTable
ALTER TABLE "procedure" ADD COLUMN     "return_cycle_days" INTEGER;

-- CreateTable
CREATE TABLE "recovery_action" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "appointment_id" UUID,
    "queue" "recovery_queue" NOT NULL,
    "status" "recovery_action_status" NOT NULL,
    "channel" "recovery_channel" NOT NULL,
    "note" VARCHAR(500),
    "member_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recovery_action_pk" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recovery_action_patient_idx" ON "recovery_action"("clinic_id", "patient_id", "created_at");

-- CreateIndex
CREATE INDEX "recovery_action_appointment_idx" ON "recovery_action"("appointment_id");

-- CreateIndex
CREATE INDEX "appointment_recovery_idx" ON "appointment"("clinic_id", "patient_id", "status", "start_at");

-- AddForeignKey
ALTER TABLE "recovery_action" ADD CONSTRAINT "recovery_action_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_action" ADD CONSTRAINT "recovery_action_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_action" ADD CONSTRAINT "recovery_action_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
