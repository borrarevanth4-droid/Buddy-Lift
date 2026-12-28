-- Lock the tables away from Supabase's public Data API (PostgREST).
-- The app talks to Postgres directly through Prisma as the table owner, which RLS does not
-- restrict, so the app is unaffected. The anon/authenticated roles used with the public
-- publishable key get no rows (RLS on, no policies) and no table privileges.

ALTER TABLE "users"              ENABLE ROW LEVEL SECURITY;
ALTER TABLE "jobs"               ENABLE ROW LEVEL SECURITY;
ALTER TABLE "applications"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitations"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "otp_cache"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feedbacks"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invite_requests"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rate_limits"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "match_insights"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- Only on Supabase (plain Postgres has no anon/authenticated roles).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  END IF;
END $$;
