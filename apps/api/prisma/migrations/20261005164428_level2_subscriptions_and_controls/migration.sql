-- CreateEnum
CREATE TYPE "PaymentRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "cashVarianceThreshold" DECIMAL(10,2) NOT NULL DEFAULT 500,
ADD COLUMN     "expiryNoticeSentForPeriodEnd" TIMESTAMP(3),
ADD COLUMN     "maxDiscountPercent" DECIMAL(5,2) NOT NULL DEFAULT 10,
ADD COLUMN     "onboardedAt" TIMESTAMP(3),
ADD COLUMN     "reminderSentForPeriodEnd" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "subscription_payment_request" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL,
    "months" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "reference" TEXT NOT NULL,
    "senderNumber" TEXT,
    "note" TEXT,
    "status" "PaymentRequestStatus" NOT NULL DEFAULT 'PENDING',
    "submittedById" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "subscriptionPaymentId" TEXT,

    CONSTRAINT "subscription_payment_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_setting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "trialDays" INTEGER NOT NULL DEFAULT 14,
    "graceDays" INTEGER NOT NULL DEFAULT 3,
    "reminderDays" INTEGER NOT NULL DEFAULT 3,
    "starterPrice" DECIMAL(10,2) NOT NULL DEFAULT 1500,
    "professionalPrice" DECIMAL(10,2) NOT NULL DEFAULT 3500,
    "enterprisePrice" DECIMAL(10,2) NOT NULL DEFAULT 7500,
    "bkashNumber" TEXT,
    "bkashAccountType" TEXT NOT NULL DEFAULT 'Personal',
    "paymentInstructions" TEXT,
    "supportPhone" TEXT,
    "supportEmail" TEXT,
    "announcement" TEXT,
    "allowSelfSignup" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "platform_setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_device" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL,
    "lastIp" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_device_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_payment_request_subscriptionPaymentId_key" ON "subscription_payment_request"("subscriptionPaymentId");

-- CreateIndex
CREATE INDEX "subscription_payment_request_organizationId_idx" ON "subscription_payment_request"("organizationId");

-- CreateIndex
CREATE INDEX "subscription_payment_request_status_idx" ON "subscription_payment_request"("status");

-- CreateIndex
CREATE UNIQUE INDEX "login_device_userId_fingerprint_key" ON "login_device"("userId", "fingerprint");

-- AddForeignKey
ALTER TABLE "subscription_payment_request" ADD CONSTRAINT "subscription_payment_request_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payment_request" ADD CONSTRAINT "subscription_payment_request_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payment_request" ADD CONSTRAINT "subscription_payment_request_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payment_request" ADD CONSTRAINT "subscription_payment_request_subscriptionPaymentId_fkey" FOREIGN KEY ("subscriptionPaymentId") REFERENCES "subscription_payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_device" ADD CONSTRAINT "login_device_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── Hand-written (Prisma can't express these) ─────────────────────────────

-- One TrxID backs at most one recorded payment per method. Cash has no
-- reference worth guarding. References are stored trimmed + upper-case.
UPDATE "subscription_payment" SET "reference" = NULLIF(upper(btrim("reference")), '') WHERE "reference" IS NOT NULL;
CREATE UNIQUE INDEX "subscription_payment_method_reference_key"
    ON "subscription_payment" ("method", "reference")
    WHERE "reference" IS NOT NULL AND "method" <> 'CASH';

-- ...and at most one live (pending or approved) request.
CREATE UNIQUE INDEX "subscription_payment_request_live_reference_key"
    ON "subscription_payment_request" ("method", "reference")
    WHERE "status" <> 'REJECTED';

ALTER TABLE "subscription_payment_request" ADD CONSTRAINT "subscription_payment_request_sane" CHECK (
    "amount" > 0 AND "months" BETWEEN 1 AND 36 AND "plan"::text <> 'TRIAL'
    AND "method"::text IN ('BKASH', 'NAGAD', 'ROCKET', 'BANK_TRANSFER')
    AND length("reference") BETWEEN 4 AND 40
);

ALTER TABLE "organization" ADD CONSTRAINT "organization_fraud_controls_sane" CHECK (
    "maxDiscountPercent" BETWEEN 0 AND 100 AND "cashVarianceThreshold" >= 0
);

ALTER TABLE "platform_setting" ADD CONSTRAINT "platform_setting_singleton" CHECK ("id" = 1);
ALTER TABLE "platform_setting" ADD CONSTRAINT "platform_setting_sane" CHECK (
    "trialDays" BETWEEN 0 AND 90 AND "graceDays" BETWEEN 0 AND 30 AND "reminderDays" BETWEEN 0 AND 30
    AND "starterPrice" >= 0 AND "professionalPrice" >= 0 AND "enterprisePrice" >= 0
);
INSERT INTO "platform_setting" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP);

-- Hotels that already exist are past setup.
UPDATE "organization" SET "onboardedAt" = "createdAt" WHERE "onboardedAt" IS NULL;
