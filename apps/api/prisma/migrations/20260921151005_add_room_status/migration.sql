-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('CLEAN', 'DIRTY', 'CLEANING', 'INSPECTED', 'OUT_OF_SERVICE');

-- AlterTable
ALTER TABLE "room" ADD COLUMN     "status" "RoomStatus" NOT NULL DEFAULT 'CLEAN';
