-- F06 x F19: "não aguardou" (LEFT) libera o horário, como CANCELLED e NO_SHOW. A aplicação já
-- ignora LEFT na checagem de conflito; a restrição do banco passa a ignorar também, senão
-- remarcar por cima de um paciente que foi embora cairia em erro 500.
ALTER TABLE "appointment" DROP CONSTRAINT "appointment_member_no_time_overlap";

ALTER TABLE "appointment"
    ADD CONSTRAINT "appointment_member_no_time_overlap"
    EXCLUDE USING gist (
        "attended_by_member_id" WITH =,
        tsrange("start_at", "end_at", '[)') WITH &&,
        (
            CASE
                WHEN "procedure_id" IS NULL THEN "id"::text
                ELSE "procedure_id"::text
                    || ':' || extract(epoch FROM "start_at")::text
                    || ':' || extract(epoch FROM "end_at")::text
            END
        ) WITH <>
    )
    WHERE (
        "deleted_at" IS NULL
        AND "status" NOT IN ('CANCELLED', 'COMPLETED', 'NO_SHOW', 'LEFT')
    );
