-- AlterEnum
ALTER TYPE "SessionItemOrigin" ADD VALUE 'live';

-- AlterTable
ALTER TABLE "session_feedbacks" ADD COLUMN     "exerciseScore" INTEGER,
ADD COLUMN     "exerciseScores" JSONB;
