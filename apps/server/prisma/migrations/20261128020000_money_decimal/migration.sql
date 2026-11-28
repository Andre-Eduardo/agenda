-- Patient-facing money columns move from double precision to DECIMAL(12,2).
-- Values are rounded half-up to cents on the way, so 123.4500000001 becomes 123.45.

ALTER TABLE "appointment_payment"
    ALTER COLUMN "amount_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("amount_brl"::numeric, 2);

ALTER TABLE "insurance_claim"
    ALTER COLUMN "submitted_amount_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("submitted_amount_brl"::numeric, 2),
    ALTER COLUMN "approved_amount_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("approved_amount_brl"::numeric, 2),
    ALTER COLUMN "glosa_amount_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("glosa_amount_brl"::numeric, 2);

ALTER TABLE "package_plan"
    ALTER COLUMN "price_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("price_brl"::numeric, 2);

ALTER TABLE "patient_package"
    ALTER COLUMN "price_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("price_brl"::numeric, 2);

ALTER TABLE "patient_subscription"
    ALTER COLUMN "price_brl_snapshot" SET DATA TYPE DECIMAL(12,2) USING ROUND("price_brl_snapshot"::numeric, 2);

ALTER TABLE "patient_subscription_plan"
    ALTER COLUMN "price_brl" SET DATA TYPE DECIMAL(12,2) USING ROUND("price_brl"::numeric, 2);
