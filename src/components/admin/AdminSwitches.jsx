'use client';

import { useEffect, useState } from 'react';
import API_BASE_URL from '@/utils/apiConfig';
import { useDialog } from '@/components/DialogProvider';
import { muted } from './ui';

/**
 * Admin → Requests: the site-wide switches (lib/settings.js), saved through /api/admin/settings.
 * Each one asks before it changes.
 */
const SWITCHES = [
  {
    key: 'approvalRequired',
    label: 'Admin approval for new sign-ups',
    onText: 'On: new sign-ups wait here until you approve them.',
    offText: 'Off: new sign-ups get in as soon as they verify their email.',
    turnOn: { title: 'Turn admin approval on?', message: 'New sign-ups will wait in Requests until you approve them.' },
    turnOff: { title: 'Turn admin approval off?', message: 'Anyone who signs up and verifies their email gets in, without your approval. People waiting now are let in the next time they sign in. Rejected and blocked people stay out.', danger: true },
  },
  {
    key: 'paymentsEnabled',
    label: 'Payments (membership fee)',
    onText: 'On: members pay for a yearly membership before they can use BuddyLift.',
    offText: 'Off: no payment. Members see nothing about membership or payment.',
    turnOn: { title: 'Turn payments on?', message: 'Members without an active membership will be asked to pay before they can use BuddyLift.', danger: true },
    turnOff: { title: 'Turn payments off?', message: 'Every approved member can use BuddyLift for free, and the membership and payment screens disappear for members. Payments already made stay recorded.' },
  },
  {
    key: 'extraEmailsEnabled',
    label: 'Extra emails',
    onText: 'On: welcome, approved, invitations, set-password links and other updates are emailed.',
    offText: 'Off: only sign-up and password reset codes (and "you already have an account" notes) are emailed.',
    turnOn: { title: 'Turn extra emails on?', message: 'Welcome, approval, invitation, set-password and other update emails will be sent again.' },
    turnOff: { title: 'Turn extra emails off?', message: 'Only sign-up and password reset codes will be emailed. Invitations and set-password links can\'t be sent while this is off; people you add can use Forgot password to set one.' },
  },
];

export default function AdminSwitches() {
  const { confirm, notify } = useDialog();
  const [values, setValues] = useState(null);
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/admin/settings`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((d) => d && setValues(d)).catch(() => {});
  }, []);

  const toggle = async (s) => {
    if (!values || saving) return;
    const next = !values[s.key];
    const ask = next ? s.turnOn : s.turnOff;
    if (!(await confirm({ title: ask.title, message: ask.message, confirmLabel: next ? 'Turn on' : 'Turn off', ...(ask.danger ? { tone: 'danger' } : {}) }))) return;
    setSaving(s.key);
    try {
      const r = await fetch(`${API_BASE_URL}/api/admin/settings`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [s.key]: next }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || 'Could not save.');
      setValues(d);
      notify(`${s.label} is ${d[s.key] ? 'on' : 'off'}.`, 'success');
    } catch (e) {
      notify(e.message || 'Could not save.', 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-2">
      {SWITCHES.map((s) => {
        const on = values ? values[s.key] : null;
        return (
          <div key={s.key} className="flex items-center gap-3 p-3.5 rounded-2xl border border-cream-dark dark:border-dk-border bg-white/70 dark:bg-dk-surface">
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold text-charcoal dark:text-dk-text">{s.label}</div>
              <div className={`text-[12px] ${muted}`}>{on == null ? 'Loading…' : on ? s.onText : s.offText}</div>
            </div>
            <button type="button" role="switch" aria-checked={!!on} aria-label={s.label}
              disabled={on == null || !!saving} onClick={() => toggle(s)}
              className={`tap-target relative shrink-0 w-12 h-7 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-forest dark:bg-emerald-500' : 'bg-charcoal/20 dark:bg-white/20'}`}>
              <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
