-- CreateEnum
CREATE TYPE "appointment_series_status" AS ENUM ('ACTIVE', 'CANCELLED');

-- AlterTable
ALTER TABLE "appointment" ADD COLUMN     "series_id" UUID,
ADD COLUMN     "series_index" INTEGER;

-- CreateTable
CREATE TABLE "appointment_series" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "attended_by_member_id" UUID NOT NULL,
    "created_by_member_id" UUID NOT NULL,
    "procedure_id" UUID,
    "weekdays" INTEGER[],
    "time" VARCHAR(5) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "count" INTEGER,
    "until" DATE,
    "skip_holidays" BOOLEAN NOT NULL,
    "total_sessions" INTEGER NOT NULL,
    "patient_package_id" UUID,
    "patient_subscription_id" UUID,
    "status" "appointment_series_status" NOT NULL,
    "canceled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "appointment_series_pk" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_holiday" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "blocks_agenda" BOOLEAN NOT NULL,
    "created_by_member_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "clinic_holiday_pk" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "appointment_series_patient_idx" ON "appointment_series"("clinic_id", "patient_id");

-- CreateIndex
CREATE INDEX "appointment_series_package_idx" ON "appointment_series"("patient_package_id");

-- CreateIndex
CREATE INDEX "clinic_holiday_date_idx" ON "clinic_holiday"("clinic_id", "date");

-- CreateIndex
CREATE INDEX "appointment_series_idx" ON "appointment"("series_id", "series_index");

-- AddForeignKey
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "appointment_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_series" ADD CONSTRAINT "appointment_series_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_series" ADD CONSTRAINT "appointment_series_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_series" ADD CONSTRAINT "appointment_series_patient_package_id_fkey" FOREIGN KEY ("patient_package_id") REFERENCES "patient_package"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_series" ADD CONSTRAINT "appointment_series_patient_subscription_id_fkey" FOREIGN KEY ("patient_subscription_id") REFERENCES "patient_subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_holiday" ADD CONSTRAINT "clinic_holiday_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
