-- CreateEnum
CREATE TYPE "RatePlanKind" AS ENUM ('SEASONAL', 'WEEKEND', 'CORPORATE');

-- CreateEnum
CREATE TYPE "RateAdjustment" AS ENUM ('PERCENT', 'FIXED');

-- AlterTable
ALTER TABLE "reservation" ADD COLUMN     "nightlyRates" DECIMAL(10,2)[],
ADD COLUMN     "ratePlanId" TEXT;

-- CreateTable
CREATE TABLE "rate_plan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "RatePlanKind" NOT NULL,
    "roomTypeId" TEXT,
    "startDate" DATE,
    "endDate" DATE,
    "weekdays" INTEGER[],
    "adjustment" "RateAdjustment" NOT NULL,
    "value" DECIMAL(10,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_plan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rate_plan_organizationId_idx" ON "rate_plan"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "rate_plan_organizationId_name_key" ON "rate_plan"("organizationId", "name");

-- AddForeignKey
ALTER TABLE "rate_plan" ADD CONSTRAINT "rate_plan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_plan" ADD CONSTRAINT "rate_plan_roomTypeId_fkey" FOREIGN KEY ("roomTypeId") REFERENCES "room_type"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_ratePlanId_fkey" FOREIGN KEY ("ratePlanId") REFERENCES "rate_plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing bookings: every night at the booked flat rate.
UPDATE "reservation"
SET "nightlyRates" = array_fill("nightlyRate", ARRAY["checkOutDate" - "checkInDate"]);

-- One rate per night, none negative. (NOT NULL lives here rather than on the
-- column so Prisma's scalar-list mapping doesn't see drift.)
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_nightly_rates_per_night" CHECK (
    "nightlyRates" IS NOT NULL
    AND cardinality("nightlyRates") = "checkOutDate" - "checkInDate"
    AND 0 <= ALL ("nightlyRates")
);

ALTER TABLE "rate_plan" ADD CONSTRAINT "rate_plan_value_range" CHECK (
    ("adjustment" = 'PERCENT' AND "value" BETWEEN -100 AND 500)
    OR ("adjustment" = 'FIXED' AND "value" >= 0)
);
ALTER TABLE "rate_plan" ADD CONSTRAINT "rate_plan_dates_ordered" CHECK (
    "startDate" IS NULL OR "endDate" IS NULL OR "endDate" >= "startDate"
);
ALTER TABLE "rate_plan" ADD CONSTRAINT "rate_plan_weekdays_valid" CHECK (
    "weekdays" IS NOT NULL AND "weekdays" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]
);
