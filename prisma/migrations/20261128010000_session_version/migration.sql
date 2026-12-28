-- Session revocation: tokens carry this number; logout and password changes bump it.
ALTER TABLE "users" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
