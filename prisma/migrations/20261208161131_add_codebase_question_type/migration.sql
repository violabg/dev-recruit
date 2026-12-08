-- AlterEnum
ALTER TYPE "QuestionType" ADD VALUE 'codebase';

-- AlterTable
ALTER TABLE "exercise_attempts" ADD COLUMN     "codebaseStartedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "archiveName" TEXT,
ADD COLUMN     "archiveSize" INTEGER,
ADD COLUMN     "archiveUrl" TEXT,
ADD COLUMN     "repositoryUrl" TEXT,
ADD COLUMN     "timeLimit" INTEGER;
