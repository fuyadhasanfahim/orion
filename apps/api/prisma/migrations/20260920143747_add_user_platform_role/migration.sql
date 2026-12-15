-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('USER', 'SUPER_ADMIN');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "platformRole" "PlatformRole" NOT NULL DEFAULT 'USER';
