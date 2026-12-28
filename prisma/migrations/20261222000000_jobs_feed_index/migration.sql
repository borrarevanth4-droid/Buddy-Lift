-- The feed lists open jobs newest first; this index serves that order without sorting every job.
CREATE INDEX IF NOT EXISTS "jobs_isActive_createdAt_idx" ON "jobs"("isActive", "createdAt" DESC);
