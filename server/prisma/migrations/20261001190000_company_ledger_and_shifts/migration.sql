-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'CITY_LEDGER';

-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "companyId" TEXT;

-- CreateTable
CREATE TABLE "company" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "creditLimit" DECIMAL(12,2),
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_payment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "receivedById" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "company_payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_close" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedById" TEXT NOT NULL,
    "totals" JSONB NOT NULL,
    "paymentCount" INTEGER NOT NULL,
    "expectedCash" DECIMAL(12,2) NOT NULL,
    "countedCash" DECIMAL(12,2) NOT NULL,
    "difference" DECIMAL(12,2) NOT NULL,
    "note" TEXT,

    CONSTRAINT "shift_close_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "company_organizationId_idx" ON "company"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "company_organizationId_name_key" ON "company"("organizationId", "name");

-- CreateIndex
CREATE INDEX "company_payment_organizationId_idx" ON "company_payment"("organizationId");

-- CreateIndex
CREATE INDEX "company_payment_companyId_idx" ON "company_payment"("companyId");

-- CreateIndex
CREATE INDEX "shift_close_organizationId_closedAt_idx" ON "shift_close"("organizationId", "closedAt" DESC);

-- CreateIndex
CREATE INDEX "payment_companyId_idx" ON "payment"("companyId");

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company" ADD CONSTRAINT "company_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_payment" ADD CONSTRAINT "company_payment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_payment" ADD CONSTRAINT "company_payment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_payment" ADD CONSTRAINT "company_payment_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_payment" ADD CONSTRAINT "company_payment_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_close" ADD CONSTRAINT "shift_close_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_close" ADD CONSTRAINT "shift_close_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A city-ledger payment always names the company; nothing else does.
-- (Text compare: the enum value is added in this same transaction.)
ALTER TABLE "payment" ADD CONSTRAINT "payment_city_ledger_company" CHECK (
    ("method"::text = 'CITY_LEDGER') = ("companyId" IS NOT NULL)
);
-- A company pays with real money, and only in.
ALTER TABLE "company_payment" ADD CONSTRAINT "company_payment_real_money" CHECK (
    "method"::text <> 'CITY_LEDGER' AND "amount" > 0
);
ALTER TABLE "company_payment" ADD CONSTRAINT "company_payment_void_complete" CHECK (
    ("voidedAt" IS NULL AND "voidedById" IS NULL AND "voidReason" IS NULL)
    OR ("voidedAt" IS NOT NULL AND "voidedById" IS NOT NULL AND "voidReason" IS NOT NULL)
);
ALTER TABLE "company" ADD CONSTRAINT "company_credit_limit_nonneg" CHECK (
    "creditLimit" IS NULL OR "creditLimit" >= 0
);
ALTER TABLE "shift_close" ADD CONSTRAINT "shift_close_counted_nonneg" CHECK ("countedCash" >= 0);
