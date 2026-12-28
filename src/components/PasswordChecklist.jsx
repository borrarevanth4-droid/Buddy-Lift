'use client';

import { PASSWORD_RULES } from '@/utils/passwordRules';

/** Live checklist of the password rules (the API enforces the same rules). */
export default function PasswordChecklist({ password }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs px-1" aria-live="polite">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password || '');
        return (
          <li key={r.message} className={ok ? 'text-forest dark:text-sage' : 'text-charcoal-muted dark:text-gray-400'}>
            {ok ? '✓' : '○'} {r.message.charAt(0).toUpperCase() + r.message.slice(1)}
          </li>
        );
      })}
    </ul>
  );
}
