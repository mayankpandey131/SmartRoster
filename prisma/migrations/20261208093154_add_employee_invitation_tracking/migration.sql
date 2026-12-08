/*
  Warnings:

  - A unique constraint covering the columns `[clerkInvitationId]` on the table `Employee` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('NOT_INVITED', 'PENDING', 'ACCEPTED', 'LINKED', 'FAILED');

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "clerkInvitationId" TEXT,
ADD COLUMN     "invitationAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "invitationStatus" "InvitationStatus" NOT NULL DEFAULT 'NOT_INVITED',
ADD COLUMN     "invitedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Employee_clerkInvitationId_key" ON "Employee"("clerkInvitationId");
