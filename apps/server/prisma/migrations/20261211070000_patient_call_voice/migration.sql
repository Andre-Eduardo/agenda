-- Voz na TV de chamada (F07): desligada por padrão.
ALTER TABLE "patient_call_panel" ADD COLUMN "voice_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "voice_template" VARCHAR(120);
