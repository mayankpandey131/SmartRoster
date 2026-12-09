-- CreateTable
CREATE TABLE "RosterAssignmentHistory" (
    "id" TEXT NOT NULL,
    "rosterAssignmentId" TEXT NOT NULL,
    "fromEmployeeId" TEXT NOT NULL,
    "toEmployeeId" TEXT NOT NULL,
    "changedByClerkUserId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RosterAssignmentHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RosterAssignmentHistory_rosterAssignmentId_idx" ON "RosterAssignmentHistory"("rosterAssignmentId");

-- CreateIndex
CREATE INDEX "RosterAssignmentHistory_fromEmployeeId_idx" ON "RosterAssignmentHistory"("fromEmployeeId");

-- CreateIndex
CREATE INDEX "RosterAssignmentHistory_toEmployeeId_idx" ON "RosterAssignmentHistory"("toEmployeeId");

-- CreateIndex
CREATE INDEX "RosterAssignmentHistory_createdAt_idx" ON "RosterAssignmentHistory"("createdAt");

-- AddForeignKey
ALTER TABLE "RosterAssignmentHistory" ADD CONSTRAINT "RosterAssignmentHistory_rosterAssignmentId_fkey" FOREIGN KEY ("rosterAssignmentId") REFERENCES "RosterAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterAssignmentHistory" ADD CONSTRAINT "RosterAssignmentHistory_fromEmployeeId_fkey" FOREIGN KEY ("fromEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterAssignmentHistory" ADD CONSTRAINT "RosterAssignmentHistory_toEmployeeId_fkey" FOREIGN KEY ("toEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
