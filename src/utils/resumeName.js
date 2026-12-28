/**
 * Puts the name a resume shows into the onboarding form's first / middle / last name fields.
 * The name comes only from the resume: when the resume has one, it replaces whatever the form held
 * (an earlier resume's name included), all three parts together. When it has none, the form is left
 * as it is for the member to type. Client-safe.
 *
 * @param {{firstName?: string, middleName?: string, lastName?: string}} form
 * @param {string} resumeName the full name read from the resume
 * @returns {{firstName: string, middleName: string, lastName: string}}
 */
export function mergeResumeName(form, resumeName) {
  const parts = String(resumeName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return {
      firstName: String(form.firstName || '').trim(),
      middleName: String(form.middleName || '').trim(),
      lastName: String(form.lastName || '').trim(),
    };
  }
  return {
    firstName: parts[0],
    middleName: parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
    lastName: parts.length > 1 ? parts[parts.length - 1] : '',
  };
}
