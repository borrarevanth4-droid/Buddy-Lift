-- Skills a member used before but does not want jobs in (Json array, like "skills").
-- Nullable with no default: existing rows are untouched and read as an empty list.
ALTER TABLE "users" ADD COLUMN "pastSkills" JSONB;
