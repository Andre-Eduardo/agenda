-- CreateEnum
CREATE TYPE "attendance_outcome_type" AS ENUM ('RELEASE', 'RETURN', 'REFERRAL');

-- CreateEnum
CREATE TYPE "reception_task_kind" AS ENUM ('SCHEDULE_RETURN', 'COLLECT_PAYMENT', 'REFERRAL', 'MESSAGE');

-- CreateEnum
CREATE TYPE "reception_task_resolution" AS ENUM ('DONE', 'AUTO_DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "attendance_outcome" (
    "appointment_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "type" "attendance_outcome_type" NOT NULL,
    "return_in_days" INTEGER,
    "referral_to" VARCHAR(250),
    "message" VARCHAR(500),
    "recorded_by_member_id" UUID NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_outcome_pk" PRIMARY KEY ("appointment_id")
);

-- CreateTable
CREATE TABLE "reception_task" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "appointment_id" UUID,
    "attended_by_member_id" UUID,
    "kind" "reception_task_kind" NOT NULL,
    "detail" VARCHAR(250),
    "note" VARCHAR(500),
    "due_date" DATE,
    "amount_cents" INTEGER,
    "created_by_member_id" UUID NOT NULL,
    "resolution" "reception_task_resolution",
    "resolved_at" TIMESTAMP(3),
    "resolved_by_member_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reception_task_pk" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reception_task_open_idx" ON "reception_task"("clinic_id", "resolved_at", "due_date");

-- CreateIndex
CREATE INDEX "reception_task_appointment_idx" ON "reception_task"("appointment_id");

-- AddForeignKey
ALTER TABLE "attendance_outcome" ADD CONSTRAINT "attendance_outcome_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reception_task" ADD CONSTRAINT "reception_task_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reception_task" ADD CONSTRAINT "reception_task_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reception_task" ADD CONSTRAINT "reception_task_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Uma tarefa aberta por agendamento e tipo (F05). Concluir ou cancelar libera o par para uma nova tarefa.
CREATE UNIQUE INDEX "reception_task_open_unique" ON "reception_task"("appointment_id", "kind")
    WHERE "resolution" IS NULL AND "appointment_id" IS NOT NULL;
