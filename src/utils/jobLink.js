/**
 * The job's "apply" link, made safe to open: "careers.acme.com/123" → "https://careers.acme.com/123".
 * Returns '' for anything that isn't a real web address (blank, "N/A", "abc", spaces, other schemes),
 * so the app never sends a member to a wrong or broken page. Used by the server and the pages.
 */
export function safeJobUrl(value) {
  const v = String(value ?? '').trim();
  if (!v || /\s/.test(v)) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return '';
    const host = url.hostname;
    // A real public host: name.ending, where the ending is letters (or an international xn-- one).
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i.test(host)) return '';
    return url.href;
  } catch {
    return '';
  }
}
