-- Per-member activity log for admins: sign-ins (and failed ones), password changes, payments,
-- and what admins did to the account. Holds no passwords, tokens, codes or IP addresses.
CREATE TABLE "user_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "detail" VARCHAR(200),
    "device" VARCHAR(80),
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_logs_userId_createdAt_idx" ON "user_logs"("userId", "createdAt");
CREATE INDEX "user_logs_createdAt_idx" ON "user_logs"("createdAt");

ALTER TABLE "user_logs" ADD CONSTRAINT "user_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Like every other table: the public Data API (anon / authenticated) gets nothing.
ALTER TABLE "user_logs" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "user_logs" FROM anon, authenticated;
  END IF;
END $$;
