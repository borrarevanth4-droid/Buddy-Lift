/**
 * How a member joined, for the admin Members Directory.
 *
 * `joinedVia` is recorded at sign-up since 2026-12; older accounts are described from what they
 * already have (invitedByCode, isLegacyMember).
 *
 * @param {{ joinedVia?: string|null, invitedByCode?: string|null, isLegacyMember?: boolean }} user
 * @param {Map<string,string>} memberNames  member personal code → that member's name
 * @param {Map<string,{ invitedByName: string|null }>} invitations  email-invitation code → who sent it
 * @returns {{ type: string, label: string, invitedByName: string|null }}
 */
export function describeJoin(user, memberNames = new Map(), invitations = new Map()) {
  const code = user.invitedByCode || null;

  if (user.joinedVia === 'ADMIN_ADDED' || (!user.joinedVia && !code && user.isLegacyMember)) {
    return { type: 'ADMIN_ADDED', label: 'Added by admin', invitedByName: null };
  }
  if (code && invitations.has(code)) {
    const name = invitations.get(code).invitedByName;
    return name
      ? { type: 'EMAIL_INVITE', label: `Email invite from ${name}`, invitedByName: name }
      : { type: 'ADMIN_INVITE', label: 'Invited by admin', invitedByName: null };
  }
  if (code) {
    const name = memberNames.get(code) || null;
    const via = user.joinedVia === 'INVITE_LINK' ? 'INVITE_LINK' : 'INVITE_CODE';
    const what = via === 'INVITE_LINK' ? 'Invite link' : 'Invite code';
    return { type: via, label: name ? `${what} from ${name}` : what, invitedByName: name };
  }
  return { type: 'SIGN_UP', label: 'Signed up · approved by admin', invitedByName: null };
}
