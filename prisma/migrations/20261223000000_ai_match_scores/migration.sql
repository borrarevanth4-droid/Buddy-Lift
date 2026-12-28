-- AI match scores, saved per member and job (lib/aiMatch.js). The text columns were for the AI
-- explanation, which is gone; they get defaults so score rows need no text.
ALTER TABLE "match_insights" ADD COLUMN IF NOT EXISTS "score" INTEGER;
ALTER TABLE "match_insights" ADD COLUMN IF NOT EXISTS "parts" JSONB;
ALTER TABLE "match_insights" ALTER COLUMN "summary" SET DEFAULT '';
ALTER TABLE "match_insights" ALTER COLUMN "suggestion" SET DEFAULT '';
ALTER TABLE "match_insights" ALTER COLUMN "experienceGap" SET DEFAULT '';
-- Old explanation rows have no score; drop them so every row is a score.
DELETE FROM "match_insights" WHERE "score" IS NULL;
