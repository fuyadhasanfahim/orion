-- CreateTable
CREATE TABLE "room_block" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "room_block_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "room_block_organizationId_idx" ON "room_block"("organizationId");

-- CreateIndex
CREATE INDEX "room_block_roomId_idx" ON "room_block"("roomId");

-- AddForeignKey
ALTER TABLE "room_block" ADD CONSTRAINT "room_block_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_block" ADD CONSTRAINT "room_block_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Maintenance windows on the same room may not overlap. btree_gist was
-- enabled by add_reservation_integrity_constraints.
ALTER TABLE "room_block" ADD CONSTRAINT "room_block_no_overlap"
    EXCLUDE USING gist (
        "roomId" WITH =,
        daterange("startDate", "endDate", '[)') WITH &&
    );

ALTER TABLE "room_block" ADD CONSTRAINT "room_block_valid_range"
    CHECK ("endDate" > "startDate");
