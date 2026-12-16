BEGIN;

ALTER TABLE "employee_salary"
    DROP CONSTRAINT "employee_salary_month_check",
    ALTER COLUMN "effectiveMonth" TYPE DATE USING ("effectiveMonth" || '-01')::DATE;

ALTER TABLE "employee_salary" RENAME COLUMN "effectiveMonth" TO "effectiveDate";

COMMIT;
