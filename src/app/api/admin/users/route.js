import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { handle, json, pagination } from '@/lib/http';

const ROLES = ['USER', 'LEGACY', 'INVITED', 'ADMIN'];

/** Paginated member list for admins (limit capped at 100). */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const url = new URL(request.url);
  const { page, limit, skip } = pagination(url);

  const where = { deletedAt: null };
  const role = url.searchParams.get('role')?.toUpperCase();
  if (role && ROLES.includes(role)) where.role = role;
  const isVerified = url.searchParams.get('isVerified');
  if (isVerified === 'true' || isVerified === 'false') where.isVerified = isVerified === 'true';

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: { id: true, email: true, fullName: true, role: true, isVerified: true, isBlocked: true, isLegacyMember: true, isEliteMember: true, rejectedAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);
  return json({ data: users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
