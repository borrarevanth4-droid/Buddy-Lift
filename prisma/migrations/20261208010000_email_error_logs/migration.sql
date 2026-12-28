-- Email log (sent / failed / not sent and why) and server error log for admins. No codes, links,
-- message text or full email addresses are stored. Rows older than 90 days are deleted by the app.
CREATE TABLE "email_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "kind" VARCHAR(60) NOT NULL,
    "status" VARCHAR(12) NOT NULL,
    "reason" VARCHAR(200),
    "toMasked" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "email_logs_userId_createdAt_idx" ON "email_logs"("userId", "createdAt");
CREATE INDEX "email_logs_createdAt_idx" ON "email_logs"("createdAt");

ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "error_logs" (
    "id" TEXT NOT NULL,
    "method" VARCHAR(8) NOT NULL,
    "path" VARCHAR(200) NOT NULL,
    "message" VARCHAR(300) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "error_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "error_logs_createdAt_idx" ON "error_logs"("createdAt");

-- Like every other table: the public Data API (anon / authenticated) gets nothing.
ALTER TABLE "email_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "error_logs" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "email_logs" FROM anon, authenticated;
    REVOKE ALL ON TABLE "error_logs" FROM anon, authenticated;
  END IF;
END $$;
