CREATE TABLE "employee_payroll_month" (
    "employeeId" TEXT NOT NULL,
    "month" CHAR(7) NOT NULL,
    "baseSalary" DECIMAL(12,2) NOT NULL,
    "allowances" DECIMAL(12,2) NOT NULL,
    "deductions" DECIMAL(12,2) NOT NULL,
    "employeeName" TEXT NOT NULL,
    "department" TEXT,
    "designation" TEXT,
    "hotelName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "employee_payroll_month_pkey" PRIMARY KEY ("employeeId", "month"),
    CONSTRAINT "employee_payroll_month_period_check" CHECK ("month" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'),
    CONSTRAINT "employee_payroll_month_amount_check" CHECK (
        "baseSalary" >= 0 AND "allowances" >= 0 AND "deductions" >= 0
        AND "deductions" <= "baseSalary" + "allowances"
    ),
    CONSTRAINT "employee_payroll_month_employeeId_fkey" FOREIGN KEY ("employeeId")
        REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
