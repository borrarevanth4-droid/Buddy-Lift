import prisma from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Liveness plus a database check. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: 'ok', runtime: 'nextjs', db: true });
  } catch (err) {
    console.error('[healthz] database check failed:', err.message);
    return Response.json({ status: 'degraded', runtime: 'nextjs', db: false }, { status: 503 });
  }
}
