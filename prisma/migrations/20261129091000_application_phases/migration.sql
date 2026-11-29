/*
  Warnings:

  - The values [applied,screening,assessment,interview,decision,offer,withdrawn] on the enum `ApplicationStage` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `ownerId` on the `applications` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "ApplicationPhaseStatus" AS ENUM ('pending', 'session_planned', 'awaiting_decision', 'advanced', 'stopped');

-- CreateEnum
CREATE TYPE "PhaseOutcome" AS ENUM ('advance', 'stop');

-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('onsite', 'hybrid', 'remote');

-- AlterEnum: backfill the old stage values before the enum swap (D2)
BEGIN;
CREATE TYPE "ApplicationStage_new" AS ENUM ('triage', 'in_phases', 'hired', 'engaged', 'rejected');
ALTER TABLE "applications" ALTER COLUMN "stage" DROP DEFAULT;
ALTER TABLE "applications" ALTER COLUMN "stage" TYPE "ApplicationStage_new" USING (CASE "stage"::text WHEN 'hired' THEN 'hired' WHEN 'rejected' THEN 'rejected' WHEN 'withdrawn' THEN 'rejected' ELSE 'triage' END)::"ApplicationStage_new";
DROP TYPE "ApplicationStage";
ALTER TYPE "ApplicationStage_new" RENAME TO "ApplicationStage";
ALTER TABLE "applications" ALTER COLUMN "stage" SET DEFAULT 'triage';
COMMIT;

-- DropForeignKey
ALTER TABLE "applications" DROP CONSTRAINT "applications_ownerId_fkey";

-- DropIndex
DROP INDEX "applications_ownerId_idx";

-- AlterTable
ALTER TABLE "applications" DROP COLUMN "ownerId",
ADD COLUMN     "practicalInfo" JSONB,
ADD COLUMN     "triageNote" TEXT,
ADD COLUMN     "triageReasonId" TEXT,
ADD COLUMN     "triagedAt" TIMESTAMP(3),
ADD COLUMN     "triagedBy" TEXT,
ALTER COLUMN "stage" SET DEFAULT 'triage';

-- CreateTable
CREATE TABLE "application_phase" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "positionPhaseId" TEXT NOT NULL,
    "status" "ApplicationPhaseStatus" NOT NULL DEFAULT 'pending',
    "outcome" "PhaseOutcome",
    "reasonId" TEXT,
    "note" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_phase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "application_phase_applicationId_idx" ON "application_phase"("applicationId");

-- CreateIndex
CREATE INDEX "application_phase_positionPhaseId_idx" ON "application_phase"("positionPhaseId");

-- CreateIndex
CREATE INDEX "application_phase_status_idx" ON "application_phase"("status");

-- CreateIndex
CREATE UNIQUE INDEX "application_phase_applicationId_positionPhaseId_key" ON "application_phase"("applicationId", "positionPhaseId");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_triageReasonId_fkey" FOREIGN KEY ("triageReasonId") REFERENCES "reason"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_triagedBy_fkey" FOREIGN KEY ("triagedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_phase" ADD CONSTRAINT "application_phase_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_phase" ADD CONSTRAINT "application_phase_positionPhaseId_fkey" FOREIGN KEY ("positionPhaseId") REFERENCES "position_phase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_phase" ADD CONSTRAINT "application_phase_reasonId_fkey" FOREIGN KEY ("reasonId") REFERENCES "reason"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_phase" ADD CONSTRAINT "application_phase_decidedBy_fkey" FOREIGN KEY ("decidedBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
