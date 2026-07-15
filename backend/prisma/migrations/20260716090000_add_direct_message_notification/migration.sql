-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'DIRECT_MESSAGE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "prefDirectMessage" BOOLEAN NOT NULL DEFAULT true;
