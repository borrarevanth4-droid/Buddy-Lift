import prisma from '@/lib/db';
import { notFound } from '@/lib/http';

/** Admin actions target existing, non-deleted users. */
export async function findUserForAdmin(id) {
  const user = await prisma.user.findFirst({ where: { id, deletedAt: null } });
  if (!user) throw notFound('User not found.', 'USER_NOT_FOUND');
  return user;
}

/** Inviter names for a list of invitation codes, in one query (v2 ran one per user). */
export async function inviterNames(codes) {
  const unique = [...new Set(codes.filter(Boolean))];
  if (!unique.length) return new Map();
  const inviters = await prisma.user.findMany({ where: { invitationCode: { in: unique } }, select: { invitationCode: true, fullName: true } });
  return new Map(inviters.map((u) => [u.invitationCode, u.fullName]));
}
