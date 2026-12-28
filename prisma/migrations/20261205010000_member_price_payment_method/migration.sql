-- A price an admin set for one member (at approval or later), in paise. NULL = the standard price.
ALTER TABLE "users" ADD COLUMN "membershipPricePaise" INTEGER;
ALTER TABLE "users" ADD CONSTRAINT "users_membershipPricePaise_check" CHECK ("membershipPricePaise" IS NULL OR "membershipPricePaise" >= 100);

-- How a payment was made, as Razorpay reports it (upi, card, netbanking, wallet, emi, paylater), or
-- FREE_CODE / TEST for orders that never went to Razorpay. methodDetail is the bank, wallet or card
-- network; never a card number or UPI ID.
ALTER TABLE "payments" ADD COLUMN "method" VARCHAR(20);
ALTER TABLE "payments" ADD COLUMN "methodDetail" VARCHAR(60);
-- The member's price before any coupon, so admins see what the coupon took off.
ALTER TABLE "payments" ADD COLUMN "listPaise" INTEGER;

UPDATE "payments" SET "method" = 'FREE_CODE' WHERE "razorpayOrderId" LIKE 'order\_free\_%' AND "method" IS NULL;
UPDATE "payments" SET "method" = 'TEST' WHERE "razorpayOrderId" LIKE 'order\_mock\_%' AND "method" IS NULL;
UPDATE "payments" SET "listPaise" = "amountPaise" + "discountPaise" WHERE "listPaise" IS NULL;

CREATE INDEX "payments_status_paidAt_idx" ON "payments"("status", "paidAt");
