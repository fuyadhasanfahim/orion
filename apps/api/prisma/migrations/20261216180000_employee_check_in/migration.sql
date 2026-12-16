BEGIN;

ALTER TABLE "employee" ADD COLUMN "requireCheckIn" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "employee_check_in_period" (
    "employeeId" TEXT NOT NULL REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    PRIMARY KEY ("employeeId", "startDate"),
    CHECK ("endDate" IS NULL OR "endDate" >= "startDate")
);

CREATE UNIQUE INDEX "employee_check_in_period_open" ON "employee_check_in_period" ("employeeId") WHERE "endDate" IS NULL;

COMMIT;
