-- AlterEnum
ALTER TYPE "ChargeCategory" ADD VALUE 'DISCOUNT';

-- DropIndex
DROP INDEX "invoice_reservationId_key";

-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedById" TEXT;

-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "receiptSequence" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "receiptNumber" TEXT;

-- CreateIndex
CREATE INDEX "invoice_reservationId_idx" ON "invoice"("reservationId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_organizationId_receiptNumber_key" ON "payment"("organizationId", "receiptNumber");

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Discounts are the only negative charges: one line, below zero. (Compared
-- as text so this doesn't reference the enum value added above in the same
-- transaction.)
ALTER TABLE "folio_charge" DROP CONSTRAINT "folio_charge_unit_price_nonneg";
ALTER TABLE "folio_charge" ADD CONSTRAINT "folio_charge_unit_price_sign" CHECK (
    ("category"::text = 'DISCOUNT' AND "unitPrice" < 0 AND "quantity" = 1)
    OR ("category"::text <> 'DISCOUNT' AND "unitPrice" >= 0)
);

-- A void is all-or-nothing, and only one non-voided invoice per stay.
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_void_complete" CHECK (
    ("voidedAt" IS NULL AND "voidedById" IS NULL AND "voidReason" IS NULL)
    OR ("voidedAt" IS NOT NULL AND "voidedById" IS NOT NULL AND "voidReason" IS NOT NULL)
);
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_one_active_per_reservation"
    EXCLUDE USING gist ("reservationId" WITH =) WHERE ("voidedAt" IS NULL);

-- Number existing payments per hotel in the order they were received, and
-- move each hotel's counter past them.
WITH numbered AS (
    SELECT id, "organizationId",
           ROW_NUMBER() OVER (PARTITION BY "organizationId" ORDER BY "receivedAt", id) AS n,
           EXTRACT(YEAR FROM "receivedAt" AT TIME ZONE 'Asia/Dhaka')::int AS yr
    FROM "payment"
)
UPDATE "payment" p
SET "receiptNumber" = 'RCT-' || numbered.yr || '-' || LPAD(numbered.n::text, 5, '0')
FROM numbered
WHERE p.id = numbered.id;

UPDATE "organization" o
SET "receiptSequence" = sub.cnt
FROM (SELECT "organizationId", COUNT(*) AS cnt FROM "payment" GROUP BY "organizationId") sub
WHERE o.id = sub."organizationId";
