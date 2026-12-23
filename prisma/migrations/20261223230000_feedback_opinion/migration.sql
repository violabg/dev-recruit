-- CreateEnum
CREATE TYPE "AdvanceOpinion" AS ENUM ('yes', 'unsure', 'no');

-- AlterTable
ALTER TABLE "session_feedbacks" ADD COLUMN     "opinion" "AdvanceOpinion";
