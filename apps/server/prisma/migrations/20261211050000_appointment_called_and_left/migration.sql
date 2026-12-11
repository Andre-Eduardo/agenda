-- F06: chamado separado de em atendimento, e "não aguardou"
ALTER TYPE "appointment_status" ADD VALUE IF NOT EXISTS 'CALLED' BEFORE 'IN_PROGRESS';
ALTER TYPE "appointment_status" ADD VALUE IF NOT EXISTS 'LEFT';

ALTER TABLE "appointment"
    ADD COLUMN "started_at" TIMESTAMP(3),
    ADD COLUMN "left_at" TIMESTAMP(3),
    ADD COLUMN "left_reason" TEXT;

-- Atendimentos já iniciados pelo fluxo antigo começaram no momento da chamada.
UPDATE "appointment" SET "started_at" = "called_at" WHERE "status" IN ('IN_PROGRESS', 'COMPLETED') AND "called_at" IS NOT NULL;
