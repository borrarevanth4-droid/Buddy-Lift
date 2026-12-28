import { ALIASES, SKILLS } from '@/lib/skillTaxonomy';

// Every way of writing a known skill → its standard name, for suggestions as the member types.
const ENTRIES = [...ALIASES.entries(), ...[...SKILLS.keys()].map((n) => [n.toLowerCase(), n])];

/**
 * Up to `limit` known skills matching what was typed ("js" → JavaScript, "post" → PostgreSQL),
 * best first: exact, then starts-with, then contains. Skips skills already chosen. Members can still
 * add a skill that isn't in the list.
 */
export function suggestSkills(typed, chosen = [], limit = 6) {
  const q = String(typed || '').trim().toLowerCase();
  if (!q) return [];
  const taken = new Set(chosen.map((s) => String(s).trim().toLowerCase()));
  const score = new Map();
  for (const [alias, name] of ENTRIES) {
    if (taken.has(name.toLowerCase())) continue;
    const words = alias.split(' ');
    let s = alias === q ? 0 : alias.startsWith(q) ? 1 : words.some((w) => w.startsWith(q)) ? 2 : alias.includes(q) ? 3 : null;
    // The skill's own name beats another way of writing it ("type" → TypeScript before Prisma's "typeorm").
    if (s != null && alias !== name.toLowerCase()) s += 0.5;
    if (s != null && (!score.has(name) || s < score.get(name))) score.set(name, s);
  }
  return [...score.entries()].sort((a, b) => a[1] - b[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))
    .slice(0, limit).map(([name]) => name);
}
