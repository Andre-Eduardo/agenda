ALTER TABLE "procedure"
    ADD COLUMN "max_concurrent_patients" INTEGER NOT NULL DEFAULT 1,
    ADD CONSTRAINT "procedure_max_concurrent_patients_positive" CHECK ("max_concurrent_patients" > 0);

ALTER TABLE "room"
    ADD COLUMN "capacity" INTEGER NOT NULL DEFAULT 1,
    ADD CONSTRAINT "room_capacity_positive" CHECK ("capacity" > 0);

CREATE INDEX "appointment_patient_schedule_idx" ON "appointment"("clinic_id", "patient_id", "start_at");

-- F19: a professional may hold several appointments in the same slot when they form a group
-- (same procedure, same start and end). The member constraint now only rejects overlaps
-- between different groups: rows without a procedure use their own id as the key, so they
-- still conflict with any overlap. The group size limit is enforced by the application
-- under the member advisory lock.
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
        AND "status" NOT IN ('CANCELLED', 'COMPLETED', 'NO_SHOW')
    );

-- Rooms with capacity > 1 accept overlapping appointments from different professionals, which a
-- row-level exclusion constraint cannot express. Room capacity is enforced by the application
-- under the room advisory lock (lockRoomSchedule).
ALTER TABLE "appointment" DROP CONSTRAINT "appointment_room_no_time_overlap";
