-- Skill index for the feed: each job's lower-case canonical skills (required + nice-to-have).
-- The feed asks for jobs whose skillKeys overlap the member's skills (&&), which this GIN index
-- answers without reading every job. Existing jobs are filled by scripts/backfill-skill-keys.mjs.
ALTER TABLE "jobs" ADD COLUMN "skillKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "jobs_skillKeys_idx" ON "jobs" USING GIN ("skillKeys");
