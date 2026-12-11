-- F15: perfil por profissão
CREATE TYPE "profession_kind" AS ENUM ('MEDICINE', 'PHYSIOTHERAPY', 'PSYCHOLOGY', 'NUTRITION', 'NURSING', 'OTHER');
CREATE TYPE "council_kind" AS ENUM ('CRM', 'CREFITO', 'CRP', 'CRN', 'COREN');

ALTER TABLE "professional"
    ADD COLUMN "profession_kind" "profession_kind" NOT NULL DEFAULT 'MEDICINE',
    ADD COLUMN "council" "council_kind",
    ADD COLUMN "council_state" CHAR(2);

-- Profissão inicial a partir do grupo de especialidade já inferido.
UPDATE "professional"
SET "profession_kind" = CASE
        WHEN "specialty" ~* 'psiquiatr' THEN 'MEDICINE'::"profession_kind"
        ELSE CASE "specialty_normalized"
        WHEN 'REABILITACAO' THEN 'PHYSIOTHERAPY'::"profession_kind"
        WHEN 'SAUDE_MENTAL' THEN 'PSYCHOLOGY'::"profession_kind"
        WHEN 'NUTRICAO_DIETETICA' THEN 'NUTRITION'::"profession_kind"
        WHEN 'ENFERMAGEM' THEN 'NURSING'::"profession_kind"
        WHEN 'OUTROS' THEN 'OTHER'::"profession_kind"
        ELSE CASE
            WHEN "specialty" ~* '(psicolog|psicanal)' THEN 'PSYCHOLOGY'::"profession_kind"
            WHEN "specialty" ~* 'fisioter' THEN 'PHYSIOTHERAPY'::"profession_kind"
            WHEN "specialty" ~* 'nutri' THEN 'NUTRITION'::"profession_kind"
            WHEN "specialty" ~* 'enferm' THEN 'NURSING'::"profession_kind"
            ELSE 'MEDICINE'::"profession_kind"
        END
    END
    END;

-- Conselho padrão da profissão.
UPDATE "professional"
SET "council" = CASE "profession_kind"
        WHEN 'MEDICINE' THEN 'CRM'::"council_kind"
        WHEN 'PHYSIOTHERAPY' THEN 'CREFITO'::"council_kind"
        WHEN 'PSYCHOLOGY' THEN 'CRP'::"council_kind"
        WHEN 'NUTRITION' THEN 'CRN'::"council_kind"
        WHEN 'NURSING' THEN 'COREN'::"council_kind"
        ELSE NULL
    END
WHERE "council" IS NULL;
