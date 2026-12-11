-- CreateEnum
CREATE TYPE "waitlist_status" AS ENUM ('ACTIVE', 'OFFERED', 'BOOKED', 'REMOVED');

-- CreateEnum
CREATE TYPE "day_period" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');

-- CreateEnum
CREATE TYPE "waitlist_offer_outcome" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "waitlist_offer_channel" AS ENUM ('WHATSAPP', 'SMS', 'EMAIL');

-- CreateTable
CREATE TABLE "waitlist_entry" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "professional_member_id" UUID,
    "procedure_id" UUID,
    "weekdays" INTEGER[],
    "periods" "day_period"[],
    "earliest_date" DATE,
    "note" VARCHAR(500),
    "status" "waitlist_status" NOT NULL,
    "created_by_member_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waitlist_entry_pk" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waitlist_offer" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "slot_start" TIMESTAMP(3) NOT NULL,
    "slot_end" TIMESTAMP(3) NOT NULL,
    "procedure_id" UUID,
    "source_appointment_id" UUID,
    "channel" "waitlist_offer_channel" NOT NULL,
    "provider_message_id" TEXT,
    "sent_at" TIMESTAMP(3) NOT NULL,
    "sent_by_member_id" UUID NOT NULL,
    "outcome" "waitlist_offer_outcome" NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "appointment_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waitlist_offer_pk" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "waitlist_entry_status_idx" ON "waitlist_entry"("clinic_id", "status", "professional_member_id");

-- CreateIndex
CREATE INDEX "waitlist_entry_patient_idx" ON "waitlist_entry"("patient_id");

-- CreateIndex
CREATE INDEX "waitlist_offer_slot_idx" ON "waitlist_offer"("clinic_id", "member_id", "slot_start");

-- CreateIndex
CREATE INDEX "waitlist_offer_patient_sent_idx" ON "waitlist_offer"("patient_id", "sent_at");

-- AddForeignKey
ALTER TABLE "waitlist_entry" ADD CONSTRAINT "waitlist_entry_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entry" ADD CONSTRAINT "waitlist_entry_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_offer" ADD CONSTRAINT "waitlist_offer_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_offer" ADD CONSTRAINT "waitlist_offer_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "waitlist_entry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_offer" ADD CONSTRAINT "waitlist_offer_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_offer" ADD CONSTRAINT "waitlist_offer_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
