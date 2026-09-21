/*
  Warnings:

  - Made the column `guestId` on table `reservation` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "reservation" ALTER COLUMN "guestId" SET NOT NULL;
