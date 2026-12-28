import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { paymentsEnabled } from '@/lib/settings';
import { priceWithCode } from '@/lib/discounts';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { memberListPaise } from '@/lib/payments';
import { rateLimit } from '@/lib/rate-limit';

const schema = z.object({ code: z.string().trim().min(1, 'Enter a code.').max(40, 'This code isn\'t valid.') });

/**
 * "Apply" on the membership page: checks a discount code for this member and returns the price with
 * it. Nothing is reserved; the order re-checks everything. Limited to 15 tries an hour, so codes
 * can't be guessed.
 */
export const POST = handle(async (request) => {
  // Payments switched off: members must not learn there is a payment at all.
  if (!(await paymentsEnabled())) return errorJson(404, 'Not found.', 'NOT_FOUND');
  const user = await requireUser(request, { allowUnpaid: true });
  await rateLimit(`discount-quote:${user.id}`, 15, 60 * 60);
  const { code } = await parseJson(request, schema);
  const price = await priceWithCode(code, user, memberListPaise(user));
  if (price.error) return errorJson(400, price.error, 'INVALID_CODE');
  return json({
    code: price.code.code,
    type: price.code.type,
    value: price.code.value,
    listInr: price.listPaise / 100,
    discountInr: price.discountPaise / 100,
    payInr: price.amountPaise / 100,
    free: price.amountPaise === 0,
  });
});
