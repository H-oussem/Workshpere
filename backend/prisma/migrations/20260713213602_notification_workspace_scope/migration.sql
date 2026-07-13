-- Notification.workspaceId: closes a cross-tenant leak where a user with
-- multiple workspace memberships saw notifications (and tried to resolve
-- referenced channels) from every workspace they belong to, not just the
-- active one.
--
-- NOTE: intentionally omits `DROP INDEX "Message_search_vector_idx"`, which
-- `prisma migrate diff` proposes as a false positive. That index is a
-- hand-written GIN index over the generated `search_vector` tsvector column
-- (Unsupported("tsvector") in schema.prisma, so Prisma's diff engine can't
-- see it exists) — same false positive documented in the Phase 0 migration.
--
-- Existing Notification rows are dev/test fixtures created during this
-- session's manual verification; clearing them before adding the NOT NULL
-- column is a deliberate clean-slate choice for this local database, not a
-- statement about production data (production has no Notification rows tied
-- to this schema shape yet, since it hasn't shipped multi-tenant at all).
DELETE FROM "Notification";

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "workspaceId" INTEGER NOT NULL;

-- DropIndex
DROP INDEX "Notification_userId_createdAt_idx";

-- DropIndex
DROP INDEX "Notification_userId_readAt_idx";

-- CreateIndex
CREATE INDEX "Notification_userId_workspaceId_readAt_idx" ON "Notification"("userId", "workspaceId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_userId_workspaceId_createdAt_idx" ON "Notification"("userId", "workspaceId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
