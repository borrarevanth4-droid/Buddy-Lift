-- Workflow analytics: one row per step (resume read, job posted, match viewed, applied, forwarded…).
-- Holds no names, emails or text.
CREATE TABLE "workflow_events" (
    "id" TEXT NOT NULL,
    "stage" VARCHAR(40) NOT NULL,
    "userId" TEXT,
    "jobId" TEXT,
    "yearsBand" VARCHAR(10) NOT NULL DEFAULT 'unknown',
    "location" VARCHAR(100) NOT NULL DEFAULT 'Unknown',
    "referralType" VARCHAR(30),
    "source" VARCHAR(10),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "workflow_events_stage_createdAt_idx" ON "workflow_events"("stage", "createdAt");
CREATE INDEX "workflow_events_createdAt_idx" ON "workflow_events"("createdAt");

-- Like every other table: the public Data API (anon / authenticated) gets nothing.
ALTER TABLE "workflow_events" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "workflow_events" FROM anon, authenticated;
  END IF;
END $$;
