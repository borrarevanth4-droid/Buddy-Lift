import { z } from 'zod';
import prisma from '@/lib/db';
import { getSessionUser } from '@/lib/auth';
import { clientIp, handle, json, parseJson } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { emailField, requiredText } from '@/lib/validation';

const MESSAGE = "Thanks! Your message has been sent. We'll reply by email.";

const schema = z.object({
  name: requiredText('Please enter your name', 120),
  email: emailField,
  message: requiredText('Please type your message', 2000),
  // Hidden field real people never fill in; bots that do get the normal answer and nothing is saved.
  website: z.string().max(200).optional(),
});

/**
 * "Contact us": anyone (login page) or a signed-in member can send a message for the admins.
 * A member's name and email come from their account, not the form.
 */
export const POST = handle(async (request) => {
  await rateLimit(`contact:ip:${clientIp(request)}`, 5, 60 * 60);
  const member = await getSessionUser(request);
  const body = await parseJson(request, member ? schema.partial({ name: true, email: true }) : schema);
  if (body.website) return json({ message: MESSAGE });

  const email = member ? member.email : body.email;
  await rateLimit(`contact:email:${email}`, 5, 60 * 60);
  await prisma.contactMessage.create({
    data: {
      name: (member ? member.fullName : body.name).slice(0, 120),
      email,
      message: body.message,
      userId: member?.id ?? null,
    },
  });
  return json({ message: MESSAGE });
});
