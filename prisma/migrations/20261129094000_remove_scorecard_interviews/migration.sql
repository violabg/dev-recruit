/*
  Warnings:

  - You are about to drop the column `criteriaAssessment` on the `evaluations` table. All the data in the column will be lost.
  - You are about to drop the column `criterionIds` on the `quiz_questions` table. All the data in the column will be lost.
  - You are about to drop the `criterion_scores` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `guide_questions` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `guide_sections` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `interview_guides` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `interview_kits` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `interview_participants` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `interview_proposals` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `interviewer_feedback` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `interviews` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `kit_item_notes` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `kit_items` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `kit_sections` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `score_overrides` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `scorecard_criteria` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `scorecards` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "criterion_scores" DROP CONSTRAINT "criterion_scores_criterionId_fkey";

-- DropForeignKey
ALTER TABLE "criterion_scores" DROP CONSTRAINT "criterion_scores_feedbackId_fkey";

-- DropForeignKey
ALTER TABLE "guide_questions" DROP CONSTRAINT "guide_questions_sectionId_fkey";

-- DropForeignKey
ALTER TABLE "guide_sections" DROP CONSTRAINT "guide_sections_guideId_fkey";

-- DropForeignKey
ALTER TABLE "interview_guides" DROP CONSTRAINT "interview_guides_createdBy_fkey";

-- DropForeignKey
ALTER TABLE "interview_guides" DROP CONSTRAINT "interview_guides_positionId_fkey";

-- DropForeignKey
ALTER TABLE "interview_kits" DROP CONSTRAINT "interview_kits_interviewId_fkey";

-- DropForeignKey
ALTER TABLE "interview_participants" DROP CONSTRAINT "interview_participants_interviewId_fkey";

-- DropForeignKey
ALTER TABLE "interview_participants" DROP CONSTRAINT "interview_participants_userId_fkey";

-- DropForeignKey
ALTER TABLE "interview_proposals" DROP CONSTRAINT "interview_proposals_applicationId_fkey";

-- DropForeignKey
ALTER TABLE "interview_proposals" DROP CONSTRAINT "interview_proposals_createdBy_fkey";

-- DropForeignKey
ALTER TABLE "interviewer_feedback" DROP CONSTRAINT "interviewer_feedback_interviewId_fkey";

-- DropForeignKey
ALTER TABLE "interviewer_feedback" DROP CONSTRAINT "interviewer_feedback_interviewerId_fkey";

-- DropForeignKey
ALTER TABLE "interviews" DROP CONSTRAINT "interviews_applicationId_fkey";

-- DropForeignKey
ALTER TABLE "interviews" DROP CONSTRAINT "interviews_createdBy_fkey";

-- DropForeignKey
ALTER TABLE "interviews" DROP CONSTRAINT "interviews_guideId_fkey";

-- DropForeignKey
ALTER TABLE "kit_item_notes" DROP CONSTRAINT "kit_item_notes_kitItemId_fkey";

-- DropForeignKey
ALTER TABLE "kit_item_notes" DROP CONSTRAINT "kit_item_notes_participantId_fkey";

-- DropForeignKey
ALTER TABLE "kit_items" DROP CONSTRAINT "kit_items_kitId_fkey";

-- DropForeignKey
ALTER TABLE "kit_items" DROP CONSTRAINT "kit_items_sectionId_fkey";

-- DropForeignKey
ALTER TABLE "kit_sections" DROP CONSTRAINT "kit_sections_kitId_fkey";

-- DropForeignKey
ALTER TABLE "score_overrides" DROP CONSTRAINT "score_overrides_createdBy_fkey";

-- DropForeignKey
ALTER TABLE "score_overrides" DROP CONSTRAINT "score_overrides_evaluationId_fkey";

-- DropForeignKey
ALTER TABLE "scorecard_criteria" DROP CONSTRAINT "scorecard_criteria_scorecardId_fkey";

-- DropForeignKey
ALTER TABLE "scorecards" DROP CONSTRAINT "scorecards_createdBy_fkey";

-- DropForeignKey
ALTER TABLE "scorecards" DROP CONSTRAINT "scorecards_positionId_fkey";

-- AlterTable
ALTER TABLE "evaluations" DROP COLUMN "criteriaAssessment";

-- AlterTable
ALTER TABLE "quiz_questions" DROP COLUMN "criterionIds";

-- DropTable
DROP TABLE "criterion_scores";

-- DropTable
DROP TABLE "guide_questions";

-- DropTable
DROP TABLE "guide_sections";

-- DropTable
DROP TABLE "interview_guides";

-- DropTable
DROP TABLE "interview_kits";

-- DropTable
DROP TABLE "interview_participants";

-- DropTable
DROP TABLE "interview_proposals";

-- DropTable
DROP TABLE "interviewer_feedback";

-- DropTable
DROP TABLE "interviews";

-- DropTable
DROP TABLE "kit_item_notes";

-- DropTable
DROP TABLE "kit_items";

-- DropTable
DROP TABLE "kit_sections";

-- DropTable
DROP TABLE "score_overrides";

-- DropTable
DROP TABLE "scorecard_criteria";

-- DropTable
DROP TABLE "scorecards";

-- DropEnum
DROP TYPE "CriterionCategory";

-- DropEnum
DROP TYPE "CriterionPriority";

-- DropEnum
DROP TYPE "CriterionSource";

-- DropEnum
DROP TYPE "GuideSectionKind";

-- DropEnum
DROP TYPE "InterviewParticipantRole";

-- DropEnum
DROP TYPE "InterviewProposalStatus";

-- DropEnum
DROP TYPE "InterviewStatus";

-- DropEnum
DROP TYPE "KitItemOrigin";

-- DropEnum
DROP TYPE "KitStatus";
