import { getSessionUser } from '@/lib/auth';
import { errorJson, handle, json } from '@/lib/http';

/** Is the current session valid? Answers from the database, not the token's claims. */
export const POST = handle(async (request) => {
  const user = await getSessionUser(request);
  if (!user || user.isBlocked || !user.isVerified) return errorJson(401, 'Please log in to continue.', 'MISSING_TOKEN');
  return json({ message: 'Token is valid', user: { id: user.id, email: user.email, role: user.role } });
});
