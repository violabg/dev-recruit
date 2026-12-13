
-- CreateTable
CREATE TABLE "position_transfers" (
    "id" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "fromId" TEXT NOT NULL,
    "fromName" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "toName" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "position_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_corrections" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "positionId" TEXT,
    "applicationId" TEXT,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "undoOfId" TEXT,
    "seenAt" TIMESTAMP(3),

    CONSTRAINT "admin_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "position_transfers_positionId_createdAt_idx" ON "position_transfers"("positionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_corrections_undoOfId_key" ON "admin_corrections"("undoOfId");

-- CreateIndex
CREATE INDEX "admin_corrections_createdAt_idx" ON "admin_corrections"("createdAt");

-- CreateIndex
CREATE INDEX "admin_corrections_positionId_seenAt_idx" ON "admin_corrections"("positionId", "seenAt");

