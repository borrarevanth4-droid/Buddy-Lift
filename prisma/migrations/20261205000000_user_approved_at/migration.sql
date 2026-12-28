-- When an admin approved the account (the admin dashboard shows request → approval times).
-- Accounts approved before this column existed keep NULL ("not recorded"), except members an admin
-- added directly: they were approved the moment they were created.
ALTER TABLE "users" ADD COLUMN "approvedAt" TIMESTAMP(3);

UPDATE "users" SET "approvedAt" = "createdAt"
WHERE "isVerified" = true AND "joinedVia" = 'ADMIN_ADDED' AND "approvedAt" IS NULL;

CREATE INDEX "users_approvedAt_idx" ON "users"("approvedAt");
