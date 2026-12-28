import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { handle, json } from '@/lib/http';

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfUtcDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/**
 * Has someone already posted this role? Newest active job whose company contains `company` and
 * whose title contains the first 10 characters of `title`. Returns the shape the Post a Job page
 * reads ({duplicate, postedBy, daysAgo, title, company}); v2 only checked the member's own posts
 * and returned fields the page never read, so the warning never appeared.
 */
export const GET = handle(async (request) => {
  await requireUser(request);
  const url = new URL(request.url);
  const company = url.searchParams.get('company')?.trim() || '';
  const title = url.searchParams.get('title')?.trim() || '';
  if (!company || !title) return json({ duplicate: false, isDuplicate: false, existingJob: null });

  const match = await prisma.job.findFirst({
    where: {
      isActive: true,
      companyName: { contains: company, mode: 'insensitive' },
      title: { contains: title.substring(0, 10), mode: 'insensitive' },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, title: true, companyName: true, createdAt: true, postedBy: { select: { fullName: true } } },
  });
  if (!match) return json({ duplicate: false, isDuplicate: false, existingJob: null });

  return json({
    duplicate: true,
    isDuplicate: true,
    postedBy: match.postedBy.fullName,
    daysAgo: Math.round((startOfUtcDay(new Date()) - startOfUtcDay(match.createdAt)) / DAY_MS),
    title: match.title,
    company: match.companyName,
    existingJob: { id: match.id, title: match.title, companyName: match.companyName },
  });
});
