BEGIN;

CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'REVIEWED', 'APPROVED', 'PAID');

ALTER TABLE "employee_payroll_month"
    ADD COLUMN "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "reviewedAt" TIMESTAMP(3),
    ADD COLUMN "reviewedBy" TEXT,
    ADD COLUMN "approvedAt" TIMESTAMP(3),
    ADD COLUMN "approvedBy" TEXT,
    ADD COLUMN "paidAt" TIMESTAMP(3),
    ADD COLUMN "paidBy" TEXT,
    ADD COLUMN "paymentReference" VARCHAR(120),
    ADD CONSTRAINT "employee_payroll_month_workflow_check" CHECK (
        "revision" > 0
        AND (("status" <> 'DRAFT') = ("reviewedAt" IS NOT NULL AND "reviewedBy" IS NOT NULL))
        AND (("status" IN ('APPROVED', 'PAID')) = ("approvedAt" IS NOT NULL AND "approvedBy" IS NOT NULL))
        AND (("status" = 'PAID') = ("paidAt" IS NOT NULL AND "paidBy" IS NOT NULL AND "paymentReference" IS NOT NULL))
        AND ("paymentReference" IS NULL OR btrim("paymentReference") <> '')
    );

COMMIT;
