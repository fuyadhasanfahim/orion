BEGIN;

ALTER TABLE "employee" ADD COLUMN "mobile" TEXT;
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'ABSENT', 'LEAVE');

CREATE TABLE "employee_salary" (
    "employeeId" TEXT NOT NULL,
    "effectiveMonth" CHAR(7) NOT NULL,
    "baseSalary" DECIMAL(12,2) NOT NULL,
    CONSTRAINT "employee_salary_pkey" PRIMARY KEY ("employeeId", "effectiveMonth"),
    CONSTRAINT "employee_salary_month_check" CHECK ("effectiveMonth" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'),
    CONSTRAINT "employee_salary_amount_check" CHECK ("baseSalary" >= 0),
    CONSTRAINT "employee_salary_employeeId_fkey" FOREIGN KEY ("employeeId")
        REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "employee_attendance" (
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    CONSTRAINT "employee_attendance_pkey" PRIMARY KEY ("employeeId", "date"),
    CONSTRAINT "employee_attendance_employeeId_fkey" FOREIGN KEY ("employeeId")
        REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
