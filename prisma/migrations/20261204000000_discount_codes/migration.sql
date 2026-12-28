-- Discount codes for the membership payment (admin-managed), and which code each payment used.
CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'FIXED');

CREATE TABLE "discount_codes" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "type" "DiscountType" NOT NULL,
    "value" INTEGER NOT NULL,
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "allowedEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "note" VARCHAR(200),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discount_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "discount_codes_code_key" ON "discount_codes"("code");

ALTER TABLE "discount_codes" ADD CONSTRAINT "discount_codes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Existing payments are untouched: no code, no discount.
ALTER TABLE "payments" ADD COLUMN "discountCodeId" TEXT;
ALTER TABLE "payments" ADD COLUMN "discountPaise" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "payments_discountCodeId_idx" ON "payments"("discountCodeId");
-- One paid use of a code per member, even if two requests race (not expressible in schema.prisma).
CREATE UNIQUE INDEX "payments_one_paid_use_per_code" ON "payments"("userId", "discountCodeId") WHERE "status" = 'PAID' AND "discountCodeId" IS NOT NULL;
ALTER TABLE "payments" ADD CONSTRAINT "payments_discountCodeId_fkey" FOREIGN KEY ("discountCodeId") REFERENCES "discount_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Keep it away from Supabase's public Data API, like every other table.
ALTER TABLE "discount_codes" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "discount_codes" FROM anon, authenticated;
  END IF;
END $$;
