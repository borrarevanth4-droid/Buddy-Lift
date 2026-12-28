import { requireAdmin } from '@/lib/auth';
import { handle, json } from '@/lib/http';
import { PERIODS, SLICE_KEYS, workflowStats } from '@/lib/workflowStats';

/** Workflow analytics for admins: ?days=7|30|90|365&by=time|years|location|referral|source. Counts only. */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  const params = new URL(request.url).searchParams;
  const days = Number(params.get('days'));
  const by = params.get('by');
  return json(await workflowStats({ days: PERIODS[days] ? days : 30, by: SLICE_KEYS.includes(by) ? by : 'time' }));
});
