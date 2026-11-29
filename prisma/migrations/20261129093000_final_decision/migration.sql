/*
  Warnings:

  - You are about to drop the column `decisionRationale` on the `applications` table. All the data in the column will be lost.
  - You are about to drop the column `decisionWeights` on the `applications` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "applications" DROP COLUMN "decisionRationale",
DROP COLUMN "decisionWeights",
ADD COLUMN     "decisionContractType" TEXT,
ADD COLUMN     "decisionDailyRate" INTEGER,
ADD COLUMN     "decisionDurationMonths" INTEGER,
ADD COLUMN     "decisionNote" TEXT,
ADD COLUMN     "decisionReasonId" TEXT,
ADD COLUMN     "decisionSalary" INTEGER;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_decisionReasonId_fkey" FOREIGN KEY ("decisionReasonId") REFERENCES "reason"("id") ON DELETE SET NULL ON UPDATE CASCADE;
