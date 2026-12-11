-- CreateTable
CREATE TABLE "clinic_data_key" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "kek_id" TEXT NOT NULL,
    "wrapped_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinic_data_key_pk" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clinic_data_key_version_uq" ON "clinic_data_key"("clinic_id", "version");

-- AddForeignKey
ALTER TABLE "clinic_data_key" ADD CONSTRAINT "clinic_data_key_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
