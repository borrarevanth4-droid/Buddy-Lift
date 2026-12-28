import { z } from 'zod';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { handle, json, parseJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { requiredText } from '@/lib/validation';

const schema = z.object({
  subject: requiredText('Subject is required', 255),
  message: requiredText('Message is required', 2000),
});

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const { subject, message } = await parseJson(request, schema);
  await rateLimit(`feedback:${user.id}`, 10, 60 * 60);
  const feedback = await prisma.feedback.create({ data: { userId: user.id, subject, message } });
  return json({ message: 'Feedback submitted. Thank you!', data: { id: feedback.id, subject, message, createdAt: feedback.createdAt } });
});
