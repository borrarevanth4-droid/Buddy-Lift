/**
 * Rules for new passwords. The API enforces them (lib/validation.js passwordField); the sign-up and
 * reset forms show them as a live checklist.
 */
export const PASSWORD_RULES = [
  { test: (p) => p.length >= 8, message: 'at least 8 characters' },
  { test: (p) => /[A-Z]/.test(p), message: 'an uppercase letter' },
  { test: (p) => /[a-z]/.test(p), message: 'a lowercase letter' },
  { test: (p) => /\d/.test(p), message: 'a number' },
  { test: (p) => /[^A-Za-z0-9]/.test(p), message: 'a special character (e.g. ! @ # $)' },
];

/** The rule messages a password fails; empty when it is strong enough. */
export function missingPasswordRules(password) {
  return PASSWORD_RULES.filter((r) => !r.test(String(password || ''))).map((r) => r.message);
}
