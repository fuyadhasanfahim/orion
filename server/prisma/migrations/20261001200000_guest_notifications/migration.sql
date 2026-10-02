-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "notifyGuestEmail" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyGuestSms" BOOLEAN NOT NULL DEFAULT false;
