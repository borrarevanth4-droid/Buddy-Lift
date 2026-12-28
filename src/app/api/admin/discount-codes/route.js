import { z } from 'zod';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { CODE_PATTERN, normalizeCode, toAdminCode } from '@/lib/discounts';
import { errorJson, handle, json, parseJson } from '@/lib/http';
import { membershipPricePaise } from '@/lib/razorpay';
import { logUser } from '@/lib/userLog';

const schema = z.object({
  code: z.string().transform(normalizeCode).refine((c) => CODE_PATTERN.test(c), 'Code: 3 to 30 letters, numbers, - or _ (starting with a letter or number).'),
  type: z.enum(['PERCENT', 'FIXED']),
  value: z.coerce.number().int('Whole numbers only.').positive('The discount must be more than 0.'),
  maxUses: z.coerce.number().int().positive('Max uses must be at least 1.').max(100_000).nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  allowedEmails: z.array(z.string().trim().toLowerCase().email('One of the emails is not valid.')).max(500).optional().default([]),
  note: z.string().trim().max(200).nullable().optional(),
});

/** All discount codes, newest first, with how often each was used. */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const codes = await prisma.discountCode.findMany({ orderBy: { createdAt: 'desc' } });
  return json({ listPriceInr: membershipPricePaise() / 100, data: codes.map(toAdminCode) });
});

/** Creates a code. The code text is stored in capitals; members can type it in any case. */
export const POST = handle(async (request) => {
  const admin = await requireAdmin(request);
  const body = await parseJson(request, schema);
  if (body.type === 'PERCENT' && body.value > 100) return errorJson(400, 'A percentage discount can be at most 100.', 'VALIDATION_ERROR');
  if (body.type === 'FIXED' && body.value * 100 > membershipPricePaise()) {
    return errorJson(400, `A fixed discount can be at most the price (₹${membershipPricePaise() / 100}).`, 'VALIDATION_ERROR');
  }
  if (body.expiresAt && body.expiresAt <= new Date()) return errorJson(400, 'The expiry date must be in the future.', 'VALIDATION_ERROR');
  if (await prisma.discountCode.findUnique({ where: { code: body.code } })) {
    return errorJson(409, 'A code with this name already exists.', 'CODE_EXISTS');
  }
  const code = await prisma.discountCode.create({
    data: {
      code: body.code,
      type: body.type,
      value: body.value,
      maxUses: body.maxUses ?? null,
      expiresAt: body.expiresAt ?? null,
      allowedEmails: [...new Set(body.allowedEmails)],
      note: body.note || null,
      createdById: admin.id,
    },
  });
  await logUser(admin.id, 'ADMIN_COUPON_CREATED', { device: false, detail: `${code.code}: ${code.type === 'PERCENT' ? `${code.value}%` : `₹${code.value}`} off` });
  return json({ message: `Code ${code.code} created.`, code: toAdminCode(code) }, 201);
});
