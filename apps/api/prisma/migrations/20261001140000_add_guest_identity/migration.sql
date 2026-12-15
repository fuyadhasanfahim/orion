-- CreateEnum
CREATE TYPE "GuestIdType" AS ENUM ('NID', 'PASSPORT', 'DRIVING_LICENSE', 'BIRTH_CERTIFICATE', 'OTHER');

-- AlterTable
ALTER TABLE "guest" ADD COLUMN     "address" TEXT,
ADD COLUMN     "dateOfBirth" DATE,
ADD COLUMN     "idNumber" TEXT,
ADD COLUMN     "idType" "GuestIdType",
ADD COLUMN     "nationality" TEXT,
ADD COLUMN     "notes" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "guest_organizationId_idType_idNumber_key" ON "guest"("organizationId", "idType", "idNumber");


-- An ID number only makes sense with its type.
ALTER TABLE "guest" ADD CONSTRAINT "guest_id_type_with_number"
    CHECK (("idType" IS NULL) = ("idNumber" IS NULL));
