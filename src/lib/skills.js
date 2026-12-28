/**
 * Skill/tag list helpers. The Json columns hold real arrays going forward, but older rows store
 * a JSON-encoded string inside the Json value ("[\"React\"]"); toList reads both.
 */

/** Any of: array, JSON array string, comma-separated string, null → trimmed non-empty strings. */
export function toList(value) {
  let items = [];
  if (Array.isArray(value)) items = value;
  else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = [];
      }
    } else if (trimmed) {
      items = trimmed.split(',');
    }
  }
  return items.map((s) => String(s).trim()).filter(Boolean);
}

/** Keep existing order, append new skills, drop case-insensitive duplicates. */
export function mergeSkills(existing, incoming) {
  const out = [];
  const seen = new Set();
  for (const skill of [...existing, ...incoming]) {
    const s = String(skill).trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}

/** `list` without any skill in `remove` (case-insensitive). */
export function withoutSkills(list, remove) {
  const drop = new Set(remove.map((s) => String(s).trim().toLowerCase()));
  return list.filter((s) => !drop.has(String(s).trim().toLowerCase()));
}

/** First integer in an experience range ("3-5 years" → 3), or 0. */
export function parseExperienceRange(expRange) {
  if (!expRange || !String(expRange).trim() || String(expRange).toLowerCase() === 'not specified') return 0;
  const match = /\d+/.exec(String(expRange));
  return match ? Number.parseInt(match[0], 10) : 0;
}
