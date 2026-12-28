import { describe, expect, it } from 'vitest';
import { describeJoin } from '@/lib/joinMethod';

const members = new Map([['ASHA1234', 'Asha Menon']]);
const invitations = new Map([
  ['EMAIL001', { invitedByName: 'Ravi Kumar' }],
  ['ADMIN001', { invitedByName: null }],
]);

describe('describeJoin', () => {
  it('describes a plain sign-up', () => {
    expect(describeJoin({ joinedVia: 'SIGN_UP' })).toEqual({ type: 'SIGN_UP', label: 'Signed up · approved by admin', invitedByName: null });
    expect(describeJoin({}).type).toBe('SIGN_UP');
  });

  it('names the member whose link or code was used', () => {
    expect(describeJoin({ joinedVia: 'INVITE_LINK', invitedByCode: 'ASHA1234' }, members, invitations))
      .toEqual({ type: 'INVITE_LINK', label: 'Invite link from Asha Menon', invitedByName: 'Asha Menon' });
    expect(describeJoin({ joinedVia: 'INVITE_CODE', invitedByCode: 'ASHA1234' }, members, invitations).label).toBe('Invite code from Asha Menon');
    // Older accounts didn't record link vs code.
    expect(describeJoin({ invitedByCode: 'ASHA1234' }, members, invitations).type).toBe('INVITE_CODE');
    expect(describeJoin({ invitedByCode: 'GONE0000' }, members, invitations).label).toBe('Invite code');
  });

  it('tells member email invites from admin invites', () => {
    expect(describeJoin({ joinedVia: 'INVITE_LINK', invitedByCode: 'EMAIL001' }, members, invitations))
      .toEqual({ type: 'EMAIL_INVITE', label: 'Email invite from Ravi Kumar', invitedByName: 'Ravi Kumar' });
    expect(describeJoin({ invitedByCode: 'ADMIN001' }, members, invitations))
      .toEqual({ type: 'ADMIN_INVITE', label: 'Invited by admin', invitedByName: null });
  });

  it('marks members an admin added', () => {
    expect(describeJoin({ joinedVia: 'ADMIN_ADDED', isLegacyMember: true }).label).toBe('Added by admin');
    expect(describeJoin({ isLegacyMember: true }).type).toBe('ADMIN_ADDED');
  });
});
