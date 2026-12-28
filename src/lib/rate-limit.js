/**
 * Fixed-window rate limiter stored in Postgres, so the limit holds across serverless instances
 * (the previous in-memory Map reset on every cold start and shared one counter across all routes).
 */
import prisma from '@/lib/db';
import { HttpError } from '@/lib/http';

/** Throws a 429 when `key` has been used more than `max` times in the current window. */
export async function rateLimit(key, max, windowSeconds) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  const rows = await prisma.$queryRaw`
    INSERT INTO "rate_limits" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count"   = CASE WHEN "rate_limits"."resetAt" <= ${now} THEN 1 ELSE "rate_limits"."count" + 1 END,
      "resetAt" = CASE WHEN "rate_limits"."resetAt" <= ${now} THEN ${resetAt} ELSE "rate_limits"."resetAt" END
    RETURNING "count"`;
  if (Number(rows[0]?.count ?? 0) > max) {
    throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.', 'RATE_LIMIT_EXCEEDED');
  }
}

/** Like rateLimit, but returns false instead of throwing (for flows that must answer the same either way). */
export async function withinRateLimit(key, max, windowSeconds) {
  try {
    await rateLimit(key, max, windowSeconds);
    return true;
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) return false;
    throw err;
  }
}
