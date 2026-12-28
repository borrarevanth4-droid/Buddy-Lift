import { requireUser } from '@/lib/auth';
import { errorJson, handle, json } from '@/lib/http';
import { blankToNull, takenByOther } from '@/lib/users';
import { rateLimit } from '@/lib/rate-limit';

/**
 * Is this phone number / LinkedIn URL free? 409 with a message when taken (the onboarding page
 * shows it), plus the availability flags v2 returned. Requires sign-in.
 */
export const GET = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`member-lookup:${user.id}`, 30, 15 * 60);
  const url = new URL(request.url);
  const phoneNumber = blankToNull(url.searchParams.get('phoneNumber'));
  const linkedinUrl = blankToNull(url.searchParams.get('linkedinUrl'));

  const phoneAvailable = !phoneNumber || !(await takenByOther('phoneNumber', phoneNumber, user.id));
  const linkedinAvailable = !linkedinUrl || !(await takenByOther('linkedinUrl', linkedinUrl, user.id));

  if (!phoneAvailable) {
    return errorJson(409, 'This mobile number is already registered.', 'DUPLICATE_FIELD', { phoneAvailable, linkedinAvailable });
  }
  if (!linkedinAvailable) {
    return errorJson(409, 'This LinkedIn URL is already registered.', 'DUPLICATE_FIELD', { phoneAvailable, linkedinAvailable });
  }
  return json({ available: true, phoneAvailable, linkedinAvailable });
});
