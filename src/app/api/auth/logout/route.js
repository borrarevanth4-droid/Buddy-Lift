import { clearSessionCookie, getSessionUser, revokeSessions } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { logUser } from '@/lib/userLog';

/**
 * Logout ends the session on the server too: the token is revoked, so a copy of the cookie
 * (another device, a stolen one) stops working. (Before, only this browser's cookie was cleared.)
 */
export const POST = handle(async (request) => {
  const user = await getSessionUser(request);
  if (user) {
    await revokeSessions(user.id);
    await logUser(user.id, 'LOGOUT', { request });
  }
  await clearSessionCookie();
  return json({ message: 'Logged out successfully' });
});
