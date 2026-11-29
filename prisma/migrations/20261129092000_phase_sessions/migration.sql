/*
  Warnings:

  - You are about to drop the column `applicationId` on the `assessments` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[phaseSessionId]` on the table `assessments` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `phaseSessionId` to the `assessments` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('scheduled', 'in_progress', 'completed', 'cancelled', 'no_show');

-- CreateEnum
CREATE TYPE "SessionFeedbackStatus" AS ENUM ('draft', 'submitted');

-- CreateEnum
CREATE TYPE "TestOutcome" AS ENUM ('positive', 'partial', 'negative', 'not_taken');

-- CreateEnum
CREATE TYPE "SessionItemOrigin" AS ENUM ('cv', 'resume_gap', 'manual');

-- CreateEnum
CREATE TYPE "FeedbackItemSource" AS ENUM ('phase', 'session');

-- DropForeignKey
ALTER TABLE "assessments" DROP CONSTRAINT "assessments_applicationId_fkey";

-- DropIndex
DROP INDEX "assessments_applicationId_idx";

-- Delete the old per-application assessments: there is no session to bind them
-- to (no data migration; their evaluations are deleted by cascade)
DELETE FROM "assessments";

-- AlterTable
ALTER TABLE "assessments" DROP COLUMN "applicationId",
ADD COLUMN     "phaseSessionId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "phase_session" (
    "id" TEXT NOT NULL,
    "applicationPhaseId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "meetingUrl" TEXT,
    "status" "SessionStatus" NOT NULL DEFAULT 'scheduled',
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "phase_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_interviewer" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "session_interviewer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_preparation_item" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "origin" "SessionItemOrigin" NOT NULL,
    "sourceRef" TEXT,

    CONSTRAINT "session_preparation_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_feedback" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "interviewerId" TEXT NOT NULL,
    "status" "SessionFeedbackStatus" NOT NULL DEFAULT 'draft',
    "notes" TEXT,
    "testOutcome" "TestOutcome",
    "practicalInfo" JSONB,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_feedback_item" (
    "id" TEXT NOT NULL,
    "feedbackId" TEXT NOT NULL,
    "source" "FeedbackItemSource" NOT NULL,
    "sourceItemId" TEXT NOT NULL,
    "kind" "PreparationItemKind" NOT NULL,
    "text" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "checked" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,

    CONSTRAINT "session_feedback_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "phase_session_applicationPhaseId_idx" ON "phase_session"("applicationPhaseId");

-- CreateIndex
CREATE INDEX "phase_session_status_scheduledAt_idx" ON "phase_session"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "session_interviewer_userId_idx" ON "session_interviewer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "session_interviewer_sessionId_userId_key" ON "session_interviewer"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "session_preparation_item_sessionId_idx" ON "session_preparation_item"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "session_preparation_item_sessionId_order_key" ON "session_preparation_item"("sessionId", "order");

-- CreateIndex
CREATE INDEX "session_feedback_interviewerId_idx" ON "session_feedback"("interviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "session_feedback_sessionId_interviewerId_key" ON "session_feedback"("sessionId", "interviewerId");

-- CreateIndex
CREATE INDEX "session_feedback_item_feedbackId_idx" ON "session_feedback_item"("feedbackId");

-- CreateIndex
CREATE UNIQUE INDEX "session_feedback_item_feedbackId_order_key" ON "session_feedback_item"("feedbackId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "assessments_phaseSessionId_key" ON "assessments"("phaseSessionId");

-- AddForeignKey
ALTER TABLE "phase_session" ADD CONSTRAINT "phase_session_applicationPhaseId_fkey" FOREIGN KEY ("applicationPhaseId") REFERENCES "application_phase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phase_session" ADD CONSTRAINT "phase_session_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_interviewer" ADD CONSTRAINT "session_interviewer_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "phase_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_interviewer" ADD CONSTRAINT "session_interviewer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_preparation_item" ADD CONSTRAINT "session_preparation_item_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "phase_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "phase_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_interviewerId_fkey" FOREIGN KEY ("interviewerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_feedback_item" ADD CONSTRAINT "session_feedback_item_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "session_feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_phaseSessionId_fkey" FOREIGN KEY ("phaseSessionId") REFERENCES "phase_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
