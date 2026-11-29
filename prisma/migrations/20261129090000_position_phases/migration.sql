-- CreateEnum
CREATE TYPE "EngagementType" AS ENUM ('internal', 'external');

-- CreateEnum
CREATE TYPE "PreparationItemKind" AS ENUM ('checklist', 'question');

-- CreateEnum
CREATE TYPE "PreparationItemOrigin" AS ENUM ('manual', 'position');

-- AlterTable: the engagement type of every existing position is internal
ALTER TABLE "positions" ADD COLUMN     "engagementType" "EngagementType";
UPDATE "positions" SET "engagementType" = 'internal';
ALTER TABLE "positions" ALTER COLUMN "engagementType" SET NOT NULL;

-- AlterTable: the responsible of every existing position is its author
ALTER TABLE "positions" ADD COLUMN     "ownerId" TEXT;
UPDATE "positions" SET "ownerId" = "createdBy";
ALTER TABLE "positions" ALTER COLUMN "ownerId" SET NOT NULL;

-- AlterTable
ALTER TABLE "positions" ADD COLUMN     "pathTemplateId" TEXT;

-- CreateTable
CREATE TABLE "position_phase" (
    "id" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "PhaseType" NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "position_phase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phase_preparation" (
    "id" TEXT NOT NULL,
    "positionPhaseId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "phase_preparation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phase_preparation_item" (
    "id" TEXT NOT NULL,
    "preparationId" TEXT NOT NULL,
    "kind" "PreparationItemKind" NOT NULL,
    "text" TEXT NOT NULL,
    "origin" "PreparationItemOrigin" NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "phase_preparation_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "phase_preparation_interviewer" (
    "id" TEXT NOT NULL,
    "preparationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "phase_preparation_interviewer_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN     "positionPhaseId" TEXT;

-- CreateIndex
CREATE INDEX "position_phase_positionId_idx" ON "position_phase"("positionId");

-- CreateIndex
CREATE UNIQUE INDEX "position_phase_positionId_order_key" ON "position_phase"("positionId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "phase_preparation_positionPhaseId_key" ON "phase_preparation"("positionPhaseId");

-- CreateIndex
CREATE INDEX "phase_preparation_item_preparationId_idx" ON "phase_preparation_item"("preparationId");

-- CreateIndex
CREATE UNIQUE INDEX "phase_preparation_item_preparationId_order_key" ON "phase_preparation_item"("preparationId", "order");

-- CreateIndex
CREATE INDEX "phase_preparation_interviewer_preparationId_idx" ON "phase_preparation_interviewer"("preparationId");

-- CreateIndex
CREATE INDEX "phase_preparation_interviewer_userId_idx" ON "phase_preparation_interviewer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "phase_preparation_interviewer_preparationId_userId_key" ON "phase_preparation_interviewer"("preparationId", "userId");

-- CreateIndex
CREATE INDEX "positions_ownerId_idx" ON "positions"("ownerId");

-- CreateIndex
CREATE INDEX "positions_pathTemplateId_idx" ON "positions"("pathTemplateId");

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_positionPhaseId_key" ON "quizzes"("positionPhaseId");

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_pathTemplateId_fkey" FOREIGN KEY ("pathTemplateId") REFERENCES "path_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_phase" ADD CONSTRAINT "position_phase_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "positions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phase_preparation" ADD CONSTRAINT "phase_preparation_positionPhaseId_fkey" FOREIGN KEY ("positionPhaseId") REFERENCES "position_phase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phase_preparation_item" ADD CONSTRAINT "phase_preparation_item_preparationId_fkey" FOREIGN KEY ("preparationId") REFERENCES "phase_preparation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phase_preparation_interviewer" ADD CONSTRAINT "phase_preparation_interviewer_preparationId_fkey" FOREIGN KEY ("preparationId") REFERENCES "phase_preparation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "phase_preparation_interviewer" ADD CONSTRAINT "phase_preparation_interviewer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_positionPhaseId_fkey" FOREIGN KEY ("positionPhaseId") REFERENCES "position_phase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
