-- When an admin rejected the access request (the account is kept so the person sees "not accepted"
-- at login instead of "invalid email or password"). Nullable, no default: existing rows are untouched.
ALTER TABLE "users" ADD COLUMN "rejectedAt" TIMESTAMP(3);
