-- AlterTable
ALTER TABLE "reservation" ADD COLUMN     "guestId" TEXT,
ALTER COLUMN "guestEmail" DROP NOT NULL;

-- CreateTable
CREATE TABLE "guest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guest_organizationId_idx" ON "guest"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "guest_organizationId_phone_key" ON "guest"("organizationId", "phone");

-- CreateIndex
CREATE INDEX "reservation_guestId_idx" ON "reservation"("guestId");

-- AddForeignKey
ALTER TABLE "guest" ADD CONSTRAINT "guest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "guest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
