-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('owner', 'interviewer', 'admin');

-- CreateEnum
CREATE TYPE "PhaseType" AS ENUM ('screening', 'technical', 'final');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "actor" "ActorType" NOT NULL DEFAULT 'interviewer';

-- Backfill: every existing administrator stays an administrator through the new actor
UPDATE "user" SET "actor" = 'admin' WHERE "role" = 'admin';

-- CreateTable
CREATE TABLE "reason" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "path_template" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "path_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "path_template_phase" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "PhaseType" NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "path_template_phase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reason_label_key" ON "reason"("label");

-- CreateIndex
CREATE UNIQUE INDEX "path_template_name_key" ON "path_template"("name");

-- CreateIndex
CREATE INDEX "path_template_phase_templateId_idx" ON "path_template_phase"("templateId");

-- CreateIndex
CREATE UNIQUE INDEX "path_template_phase_templateId_order_key" ON "path_template_phase"("templateId", "order");

-- AddForeignKey
ALTER TABLE "path_template_phase" ADD CONSTRAINT "path_template_phase_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "path_template"("id") ON DELETE CASCADE ON UPDATE CASCADE;
