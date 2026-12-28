-- How a member joined, for the admin Members Directory: SIGN_UP, INVITE_LINK, INVITE_CODE or ADMIN_ADDED.
-- Nullable: older accounts are described from invitedByCode / isLegacyMember instead.
ALTER TABLE "users" ADD COLUMN "joinedVia" VARCHAR(20);

-- Who sent an email invitation (a member's id); null = sent by an admin, or sent before this column.
ALTER TABLE "invitations" ADD COLUMN "invitedById" TEXT;

-- "Job / link expired" reports from members on external (portal / lead) jobs; one per member per job.
CREATE TABLE "job_link_reports" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_link_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "job_link_reports_jobId_reporterId_key" ON "job_link_reports"("jobId", "reporterId");
CREATE INDEX "job_link_reports_jobId_idx" ON "job_link_reports"("jobId");

ALTER TABLE "job_link_reports" ADD CONSTRAINT "job_link_reports_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "job_link_reports" ADD CONSTRAINT "job_link_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep it away from Supabase's public Data API, like every other table.
ALTER TABLE "job_link_reports" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "job_link_reports" FROM anon, authenticated;
  END IF;
END $$;
