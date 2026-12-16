BEGIN;

CREATE TYPE "ExpenseCategory" AS ENUM ('SUPPLIES', 'UTILITIES', 'MAINTENANCE', 'RENT', 'OTHER');

CREATE TABLE "operating_expense" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "paidOn" DATE NOT NULL,
    "amount" DECIMAL(12, 2) NOT NULL,
    "description" VARCHAR(160) NOT NULL,
    "reference" VARCHAR(120),
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operating_expense_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "operating_expense_positive_amount" CHECK ("amount" > 0),
    CONSTRAINT "operating_expense_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "operating_expense_organizationId_requestId_key" ON "operating_expense"("organizationId", "requestId");
CREATE INDEX "operating_expense_organizationId_paidOn_idx" ON "operating_expense"("organizationId", "paidOn");

COMMIT;
