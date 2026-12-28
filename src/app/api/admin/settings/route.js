import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { handle, json, parseJson } from '@/lib/http';
import {
  approvalRequired, extraEmailsEnabled, paymentsEnabled,
  setApprovalRequired, setExtraEmailsEnabled, setPaymentsEnabled,
} from '@/lib/settings';
import { logUser } from '@/lib/userLog';

const schema = z.object({
  approvalRequired: z.boolean().optional(),
  paymentsEnabled: z.boolean().optional(),
  extraEmailsEnabled: z.boolean().optional(),
}).strict().refine((b) => Object.keys(b).length === 1, { message: 'Change one switch at a time.' });

// One entry per admin switch: how to save it and what the activity log says.
const SWITCHES = {
  approvalRequired: { set: setApprovalRequired, name: 'admin approval' },
  paymentsEnabled: { set: setPaymentsEnabled, name: 'payments' },
  extraEmailsEnabled: { set: setExtraEmailsEnabled, name: 'extra emails' },
};

async function current() {
  const [approval, payments, emails] = await Promise.all([approvalRequired(), paymentsEnabled(), extraEmailsEnabled()]);
  return { approvalRequired: approval, paymentsEnabled: payments, extraEmailsEnabled: emails };
}

/**
 * Admin switches. approvalRequired: new sign-ups wait for an admin. paymentsEnabled: members pay for
 * a membership (off: no payment anywhere a member can see). extraEmailsEnabled: emails other than
 * codes and sign-in links are sent.
 */
export const GET = handle(async (request) => {
  await requireAdmin(request);
  return json(await current());
});

export const PATCH = handle(async (request) => {
  const admin = await requireAdmin(request);
  const body = await parseJson(request, schema);
  const [key, on] = Object.entries(body)[0];
  await SWITCHES[key].set(on);
  await logUser(admin.id, 'ADMIN_ACTED', { device: false, detail: `Turned ${SWITCHES[key].name} ${on ? 'on' : 'off'}` });
  return json(await current());
});
