import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';

/** Phone and LinkedIn URL are unique columns: store blanks as null so empty values never collide. */
export function blankToNull(value) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

/** True if another account (including a deleted one, which still holds the unique value) uses it. */
export async function takenByOther(field, value, userId) {
  const other = await prisma.user.findFirst({ where: { [field]: value, NOT: { id: userId } }, select: { id: true } });
  return !!other;
}

export function isUniqueViolation(err) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}
