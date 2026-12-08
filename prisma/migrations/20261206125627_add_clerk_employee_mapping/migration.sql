/*
  Warnings:

  - A unique constraint covering the columns `[clerkUserId]` on the table `Employee` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[podLeadId]` on the table `Pod` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "clerkUserId" TEXT;

-- AlterTable
ALTER TABLE "Pod" ADD COLUMN     "podLeadId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Employee_clerkUserId_key" ON "Employee"("clerkUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Pod_podLeadId_key" ON "Pod"("podLeadId");

-- AddForeignKey
ALTER TABLE "Pod" ADD CONSTRAINT "Pod_podLeadId_fkey" FOREIGN KEY ("podLeadId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
