-- CallLog.workspaceId: last known follow-up from the multi-tenant pivot.
-- Without this, a user with multiple workspace memberships could see call
-- history entries (GET /api/calls/recent) mixed across every workspace
-- they belong to, not just the active one.
--
-- NOTE: intentionally omits `DROP INDEX "Message_search_vector_idx"`, which
-- `prisma migrate diff` proposes as a false positive — same documented
-- reason as the two prior migrations in this pivot (hand-written GIN index
-- over the generated search_vector column, invisible to Prisma's diff
-- engine since Unsupported("tsvector") can't declare it in schema.prisma).
--
-- Message.callLogId is a nullable FK to CallLog (call-event system
-- messages reference the call they announce). Clearing CallLog for the
-- NOT NULL column addition would otherwise fail against that FK, so
-- affected messages are unlinked (not deleted — their content is kept)
-- before the CallLog rows are cleared. Existing local CallLog rows are
-- this session's own test-call fixtures. Production was cut over to
-- multi-tenant only hours before this migration and has had no calls
-- placed against it yet in normal use, but that was not directly queried
-- before this migration was written — confirm CallLog is empty (or accept
-- clearing it) before applying this against production specifically.
UPDATE "Message" SET "callLogId" = NULL WHERE "callLogId" IS NOT NULL;
DELETE FROM "CallLog";

-- AlterTable
ALTER TABLE "CallLog" ADD COLUMN     "workspaceId" INTEGER NOT NULL;

-- CreateIndex
CREATE INDEX "CallLog_workspaceId_idx" ON "CallLog"("workspaceId");

-- AddForeignKey
ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
