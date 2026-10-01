-- AlterTable
ALTER TABLE "reservation" ADD COLUMN     "groupId" TEXT;

-- CreateTable
CREATE TABLE "reservation_group" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservation_group_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reservation_group_organizationId_idx" ON "reservation_group"("organizationId");

-- CreateIndex
CREATE INDEX "reservation_groupId_idx" ON "reservation"("groupId");

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "reservation_group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_group" ADD CONSTRAINT "reservation_group_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
