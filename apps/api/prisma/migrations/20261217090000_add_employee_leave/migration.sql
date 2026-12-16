-- CreateEnum
CREATE TYPE "LeaveType" AS ENUM ('SICK', 'REGULAR', 'PAID');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "employee_leave_request" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "type" "LeaveType" NOT NULL,
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "submittedById" TEXT NOT NULL,
    "submittedByName" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "employee_leave_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_leave_request_employeeId_status_startDate_endDate_idx" ON "employee_leave_request"("employeeId", "status", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "employee_leave_request_submittedById_idx" ON "employee_leave_request"("submittedById");

-- AddForeignKey
ALTER TABLE "employee_leave_request" ADD CONSTRAINT "employee_leave_request_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
