import { describe, expect, it } from 'vitest';
import { minutesBetween, rangeStart, rankPosters, toApprovalRow, withRanks } from '@/lib/adminDashboard';

const at = (s) => new Date(`2026-12-0${s}Z`);

describe('admin dashboard rankings', () => {
  it('ranks by jobs; ties share a rank and the most recent poster comes first', () => {
    const ranked = withRanks([
      { userId: 'a', jobs: 2, lastPostedAt: at('1T10:00:00') },
      { userId: 'b', jobs: 5, lastPostedAt: at('1T09:00:00') },
      { userId: 'c', jobs: 2, lastPostedAt: at('3T10:00:00') },
      { userId: 'd', jobs: 1, lastPostedAt: at('3T10:00:00') },
    ]);
    expect(ranked.map(r => [r.userId, r.rank])).toEqual([['b', 1], ['c', 2], ['a', 2], ['d', 4]]);
  });

  it('adds up types per member and keeps a ranking per type', () => {
    const people = new Map([['u1', { fullName: 'Asha', email: 'asha@x.com' }], ['u2', { fullName: 'Ravi', email: 'ravi@x.com' }]]);
    const { overall, byType } = rankPosters([
      { postedById: 'u1', referralType: 'DIRECT_VOUCHER', jobs: 1, firstPostedAt: at('1T08:00:00'), lastPostedAt: at('1T08:00:00') },
      { postedById: 'u1', referralType: 'INFORMATION_LEAD', jobs: 2, firstPostedAt: at('2T08:00:00'), lastPostedAt: at('4T08:00:00') },
      { postedById: 'u2', referralType: 'DIRECT_VOUCHER', jobs: 2, firstPostedAt: at('3T08:00:00'), lastPostedAt: at('3T09:00:00') },
      { postedById: 'gone', referralType: 'PORTAL_SUBMISSION', jobs: 1, firstPostedAt: at('3T08:00:00'), lastPostedAt: at('3T08:00:00') },
    ], people);

    expect(overall[0]).toMatchObject({ rank: 1, fullName: 'Asha', jobs: 3, byType: { DIRECT_VOUCHER: 1, JOB_POST: 2 } });
    expect(overall[0].firstPostedAt).toEqual(at('1T08:00:00'));
    expect(overall[0].lastPostedAt).toEqual(at('4T08:00:00'));
    expect(byType.DIRECT_VOUCHER.map(r => [r.fullName, r.rank])).toEqual([['Ravi', 1], ['Asha', 2]]);
    // Older Portal / Lead posts count as Job posts.
    expect(byType.JOB_POST.map(r => r.fullName)).toEqual(['Asha', 'Former member']);
  });
});

describe('approval times', () => {
  const now = at('5T12:00:00');

  it('measures request → approval, falling back to sign-up time', () => {
    expect(minutesBetween(at('1T10:00:00'), at('1T12:30:00'))).toBe(150);
    expect(minutesBetween(null, now)).toBeNull();
    const approved = toApprovalRow({ id: '1', fullName: 'A', email: 'a@x', isVerified: true,
      createdAt: at('1T09:00:00'), emailVerifiedAt: at('1T10:00:00'), approvedAt: at('1T12:00:00') }, now);
    expect(approved).toMatchObject({ requestedAt: at('1T10:00:00'), waitMinutes: 120 });
    const waiting = toApprovalRow({ id: '2', fullName: 'B', email: 'b@x', isVerified: false,
      createdAt: at('4T12:00:00'), emailVerifiedAt: null, approvedAt: null }, now);
    expect(waiting.waitMinutes).toBe(1440);
  });

  it('picks the period start', () => {
    expect(rangeStart('7d', now)).toEqual(new Date(now.getTime() - 7 * 86_400_000));
    expect(rangeStart('all', now)).toBeNull();
    expect(rangeStart('bogus', now)).toEqual(rangeStart('30d', now));
  });
});
