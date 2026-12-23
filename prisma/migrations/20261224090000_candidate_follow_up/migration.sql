-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "candidateNotifiedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "candidates" ADD COLUMN     "proposedResumeAt" TIMESTAMP(3),
ADD COLUMN     "proposedResumeUrl" TEXT;
