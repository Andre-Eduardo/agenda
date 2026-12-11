-- F22: sigilo por autor e tipos de registro do CFP
CREATE TYPE "record_kind" AS ENUM ('ANAMNESIS', 'SESSION_EVOLUTION', 'REFERRAL_OR_CLOSURE', 'ISSUED_DOCUMENT', 'OTHER');
CREATE TYPE "record_confidentiality" AS ENUM ('STANDARD', 'AUTHOR_ONLY');

ALTER TABLE "record"
    ADD COLUMN "record_kind" "record_kind",
    ADD COLUMN "confidentiality" "record_confidentiality" NOT NULL DEFAULT 'STANDARD';

-- Registros já existentes de psicólogos passam a sigilosos (decisão registrada em
-- docs/lgpd-inventario-dados.md): o sigilo vale para todo o prontuário psicológico, não só o novo.
UPDATE "record" AS r
SET "confidentiality" = 'AUTHOR_ONLY'
FROM "professional" AS p
WHERE p."id" = r."responsible_professional_id"
  AND p."profession_kind" = 'PSYCHOLOGY';

-- A IA nunca recebe o conteúdo de registro sigiloso: remove os trechos já indexados desses
-- registros e marca para reconstrução o contexto dos pacientes afetados.
DELETE FROM "patient_context_chunk" AS c
USING "record" AS r
WHERE c."source_type" = 'RECORD'
  AND c."source_id" = r."id"
  AND r."confidentiality" = 'AUTHOR_ONLY';

UPDATE "patient_context_snapshot" AS s
SET "status" = 'STALE',
    "timeline_summary" = NULL
WHERE EXISTS (
    SELECT 1 FROM "record" AS r
    WHERE r."patient_id" = s."patient_id"
      AND r."confidentiality" = 'AUTHOR_ONLY'
);
