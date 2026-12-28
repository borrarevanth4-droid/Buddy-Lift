/**
 * Match scores, worked out in code from the data the AI (or the rules) read from each resume and
 * job when they were saved, so a feed page needs no AI call and the score shown is a plain
 * percentage (no AI explanation). A score (0-100) is a weighted mix of four
 * parts, each 0..1:
 *
 *   skills      55%  required skills count fully, nice-to-have skills half; a skill the member
 *                    has through another (Next.js → React) counts fully, a close substitute
 *                    (MySQL for PostgreSQL) half
 *   role        15%  job title vs the member's designation: same role family, related family,
 *                    or shared words (seniority words like Senior/Lead are ignored)
 *   experience  15%  meets the requirement → full; each missing year costs a quarter
 *   location    15%  remote job, or the member's city is one of the job's → full; another city → none
 *
 * A part with no data (job lists no skills, no experience requirement, no designation) is left out
 * and the others are re-weighted, instead of guessing. A member with no skills on their profile
 * gets no score (null) and a prompt to add them, rather than a misleading 0%. Skills and years are extracted when a job
 * is saved or a resume uploaded (lib/extract.js), so scoring a feed page is pure in-memory work.
 */
import { canonicalList, extractJobRequirements, parseYearsRange } from '@/lib/extract';
import { IMPLIED_BY, SKILLS, phraseKey, skillKey } from '@/lib/skillTaxonomy';
import { toList } from '@/lib/skills';

export const WEIGHTS = { skills: 0.55, role: 0.15, experience: 0.15, location: 0.15 };
const PREFERRED_WEIGHT = 0.5;
const RELATED_CREDIT = 0.5;

// ─── Member side (computed once per request) ─────────────────────────────────

/** Every skill a member effectively has: their own plus everything those imply (transitively). */
function withImplied(skills) {
  const all = new Set(skills);
  const queue = [...skills];
  while (queue.length) {
    const entry = SKILLS.get(queue.pop());
    for (const implied of entry?.implies || []) {
      if (!all.has(implied)) {
        all.add(implied);
        queue.push(implied);
      }
    }
  }
  return all;
}

/** Member profile in the form the scorer needs. Build once, reuse for every job. */
export function memberContext({ skills, designation, yearsOfExperience, location = null }) {
  const own = canonicalList(toList(skills));
  return {
    own,
    has: withImplied(own),
    unknownKeys: own.filter((s) => !SKILLS.has(s)).map((s) => phraseKey(s)),
    role: roleOf(designation, own),
    years: Number.isFinite(yearsOfExperience) ? yearsOfExperience : null,
    city: cityKey(location),
  };
}

// ─── Location ────────────────────────────────────────────────────────────────

const CITY_SAME = { bangalore: 'bengaluru', gurgaon: 'gurugram', bombay: 'mumbai', 'new delhi': 'delhi', vizag: 'visakhapatnam', mysore: 'mysuru', trivandrum: 'thiruvananthapuram' };

/** "Bangalore, Karnataka" → "bengaluru"; null when there's no place. */
function cityKey(text) {
  const first = String(text || '').split(/[,(/|]/)[0].replace(/\s+/g, ' ').trim().toLowerCase();
  if (!first) return null;
  return CITY_SAME[first] || first;
}

/** Every city a job names ("Pune / Hyderabad", "Bengaluru, Chennai"), as keys. */
function jobCities(text) {
  return String(text || '')
    .split(/[,/|;&]| or | and /i)
    .map((p) => cityKey(p))
    .filter((c) => c && !/^(india|remote|hybrid|onsite|on-site|wfh|anywhere)$/.test(c));
}

/**
 * 1 when the member can take the job where it is, 0 when it's in another city, null when either
 * side doesn't say (left out of the score).
 */
export function scoreLocation(jobLocation, workType, memberCity) {
  if (workType === 'REMOTE' || /\bremote\b|work from home|wfh|anywhere/i.test(String(jobLocation || ''))) return 1;
  const cities = jobCities(jobLocation);
  if (!cities.length || !memberCity) return null;
  return cities.some((c) => c === memberCity || c.includes(memberCity) || memberCity.includes(c)) ? 1 : 0;
}

/**
 * The job skill keys worth fetching for this member: every job skill they would get any credit
 * for. That is their skills and what those imply (full credit), close substitutes (half), and
 * skills built on theirs in the same area (Next.js for a React developer, half). The feed asks the
 * database only for jobs whose skillKeys overlap this list.
 */
export function searchKeys(member) {
  const keys = new Set();
  for (const name of member.has) {
    keys.add(skillKey(name));
    const entry = SKILLS.get(name);
    if (!entry) continue;
    for (const r of entry.related) keys.add(skillKey(r));
    for (const child of IMPLIED_BY.get(name) || []) {
      if (SKILLS.get(child)?.category === entry.category) keys.add(skillKey(child));
    }
  }
  return [...keys];
}

// ─── Skills ──────────────────────────────────────────────────────────────────

/** For skills outside the dictionary: same words, or all words of one inside the other. */
function looseMatch(jobSkill, memberKeys) {
  const key = phraseKey(jobSkill);
  if (!key) return false;
  const words = new Set(key.split(' ').filter((w) => w.length > 2));
  return memberKeys.some((m) => {
    if (m === key) return true;
    const mw = m.split(' ').filter((w) => w.length > 2);
    if (!mw.length || !words.size) return false;
    return mw.every((w) => words.has(w)) || [...words].every((w) => mw.includes(w));
  });
}

/** How much credit the member gets for one job skill: { credit, via }. */
function creditFor(skill, member) {
  if (member.has.has(skill)) return { credit: 1, via: null };
  const entry = SKILLS.get(skill);
  if (!entry) return looseMatch(skill, member.unknownKeys) ? { credit: 1, via: null } : { credit: 0, via: null };
  const substitute = entry.related.find((r) => member.has.has(r));
  if (substitute) return { credit: RELATED_CREDIT, via: substitute };
  // The member knows what this skill builds on, in the same area (React for Next.js).
  const base = entry.implies.find((p) => member.has.has(p) && SKILLS.get(p)?.category === entry.category);
  if (base) return { credit: RELATED_CREDIT, via: base };
  return { credit: 0, via: null };
}

function scoreSkills(required, preferred, member) {
  const matched = [];
  const related = [];
  const missing = [];
  const missingPreferred = [];
  let earned = 0;
  let possible = 0;
  for (const [list, weight] of [[required, 1], [preferred, PREFERRED_WEIGHT]]) {
    for (const skill of list) {
      const { credit, via } = creditFor(skill, member);
      earned += credit * weight;
      possible += weight;
      if (credit === 1) matched.push(skill);
      else if (credit > 0) related.push({ skill, via });
      else (weight === 1 ? missing : missingPreferred).push(skill);
    }
  }
  return { value: possible ? earned / possible : null, matched, related, missing, missingPreferred };
}

// ─── Role ────────────────────────────────────────────────────────────────────

const SENIORITY = new Set(['senior', 'sr', 'jr', 'junior', 'lead', 'principal', 'staff', 'associate', 'intern', 'internship',
  'trainee', 'entry', 'level', 'mid', 'i', 'ii', 'iii', 'iv', 'v', '1', '2', '3', '4', 'graduate', 'fresher', 'student', 'the', 'and', 'of', 'for', 'with', 'in']);

function normaliseTitle(title) {
  return ` ${phraseKey(title)} `
    .replace(/ (sde|swe) /g, ' software engineer ')
    .replace(/ front end | frontend /g, ' frontend ')
    .replace(/ back end /g, ' backend ')
    .replace(/ full stack /g, ' fullstack ')
    .replace(/ (developer|programmer|dev) /g, ' engineer ')
    .replace(/ ml /g, ' machine learning ')
    .replace(/ ai /g, ' artificial intelligence ')
    .trim();
}

// Checked in order: specific families before the generic "software".
const FAMILIES = [
  ['fullstack', /\b(fullstack|mern|mean stack)\b/],
  ['mobile', /\b(mobile|android|ios|flutter|react native)\b/],
  ['data_science', /\b(data scien\w*|machine learning|artificial intelligence|deep learning|nlp|computer vision|research scientist|applied scientist)\b/],
  ['data_engineering', /\b(data engineer|etl|big data|data platform|data warehouse)\b/],
  ['analyst', /\b(data analyst|business analyst|analytics|bi engineer|bi analyst|business intelligence|reporting analyst|mis)\b/],
  ['devops', /\b(devops|sre|site reliability|cloud engineer|platform engineer|infrastructure|systems? administrator|sysadmin|network engineer)\b/],
  ['qa', /\b(qa|sdet|test|tester|testing|quality)\b/],
  ['security', /\b(security|cyber\w*|penetration|soc analyst|infosec)\b/],
  ['embedded', /\b(embedded|firmware|hardware|vlsi|electronics)\b/],
  ['design', /\b(designer|ux|ui ux|product design|visual design|graphic)\b/],
  ['product', /\b(product manager|product owner|apm|product management)\b/],
  ['project', /\b(project manager|program manager|scrum master|delivery manager|project management)\b/],
  ['frontend', /\b(frontend|ui engineer|web engineer|web designer|react|angular|vue)\b/],
  ['backend', /\b(backend|api|server|java|python|golang|node|\.net|php|ruby)\b/],
  ['marketing', /\b(marketing|seo|growth|content|social media|brand)\b/],
  ['sales', /\b(sales|business development|account executive|account manager|bdr|sdr)\b/],
  ['hr', /\b(hr|human resources|recruit\w*|talent)\b/],
  ['finance', /\b(finance|financial|accountant|accounting|audit\w*|chartered|ca)\b/],
  ['support', /\b(support|customer success|customer service|helpdesk)\b/],
  ['software', /\b(software|engineer|engineering|sde|coder|technical)\b/],
];

const ADJACENT = {
  'software|frontend': 0.7, 'software|backend': 0.7, 'software|fullstack': 0.75, 'software|mobile': 0.6,
  'software|embedded': 0.5, 'software|devops': 0.5, 'software|data_engineering': 0.5, 'software|qa': 0.45,
  'fullstack|frontend': 0.7, 'fullstack|backend': 0.7, 'backend|devops': 0.5, 'backend|data_engineering': 0.5,
  'data_engineering|data_science': 0.5, 'analyst|data_science': 0.55, 'analyst|data_engineering': 0.5,
  'frontend|mobile': 0.5, 'design|frontend': 0.35, 'product|project': 0.5, 'analyst|product': 0.4,
  'devops|security': 0.4, 'marketing|sales': 0.4, 'sales|support': 0.4,
};
const adjacency = (a, b) => ADJACENT[`${a}|${b}`] ?? ADJACENT[`${b}|${a}`] ?? 0;

// Without a (meaningful) designation, the member's strongest skill area stands in for their role.
const CATEGORY_FAMILY = { frontend: 'frontend', backend: 'backend', mobile: 'mobile', ml: 'data_science', data: 'analyst',
  devops: 'devops', cloud: 'devops', testing: 'qa', security: 'security', design: 'design', product: 'product',
  embedded: 'embedded', marketing: 'marketing' };

function roleOf(title, skills = []) {
  const text = title ? normaliseTitle(title) : '';
  if (text) {
    const words = new Set(text.split(' ').filter((w) => !SENIORITY.has(w)));
    const family = FAMILIES.find(([, re]) => re.test(text))?.[0] ?? null;
    // "Student", "Fresher" etc. say nothing about the role: fall through to the skills.
    if (family || words.size) return { family, words, inferred: false };
  }
  const counts = {};
  for (const s of skills) {
    const family = CATEGORY_FAMILY[SKILLS.get(s)?.category];
    if (family) counts[family] = (counts[family] || 0) + 1;
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 2 ? { family: top[0], words: new Set(), inferred: true } : null;
}

function scoreRole(jobRole, memberRole) {
  if (!jobRole || !memberRole) return null;
  const inter = [...jobRole.words].filter((w) => memberRole.words.has(w)).length;
  const union = new Set([...jobRole.words, ...memberRole.words]).size;
  const overlap = union ? inter / union : 0;
  let value;
  if (jobRole.family && jobRole.family === memberRole.family) value = 0.85 + 0.15 * overlap;
  else if (jobRole.family && memberRole.family && adjacency(jobRole.family, memberRole.family)) value = adjacency(jobRole.family, memberRole.family) + 0.15 * overlap;
  else value = 0.6 * overlap;
  if (memberRole.inferred) value *= 0.9;
  return Math.min(1, value);
}

// ─── Experience ──────────────────────────────────────────────────────────────

const rangeText = (min, max) => (max != null && max !== min ? `${min}-${max} years` : max === 0 ? 'no prior experience' : `${min}+ years`);
const yearsText = (n) => `${n} year${n === 1 ? '' : 's'}`;

function scoreExperience(min, max, years) {
  if (min == null) return { value: null, met: null, note: 'No experience requirement listed for this role.' };
  if (years == null) return { value: null, met: null, note: `This role asks for ${rangeText(min, max)}. Add your years of experience to your profile to compare.` };
  if (years >= min) {
    if (max != null && years > max + 3) {
      return { value: 0.8, met: true, note: `You meet the experience requirement (${rangeText(min, max)}); with ${yearsText(years)} you may be more senior than this role.` };
    }
    return { value: 1, met: true, note: `You meet the experience requirement: it asks for ${rangeText(min, max)}, you have ${yearsText(years)}.` };
  }
  const gap = min - years;
  return {
    value: Math.max(0, 1 - 0.25 * gap),
    met: false,
    note: `This role asks for ${rangeText(min, max)}; you have ${yearsText(years)}. Highlight your strongest projects to bridge the gap.`,
  };
}

// ─── Score ───────────────────────────────────────────────────────────────────

export const labelFor = (score) => (score >= 80 ? 'Excellent match' : score >= 65 ? 'Strong match' : score >= 45 ? 'Fair match' : 'Low match');

/**
 * The match between a member (from memberContext) and a job's requirements.
 * job: { title, required: [], preferred: [], minYears, maxYears, location?, workType? }
 */
export function scoreMatch(member, job) {
  const skills = scoreSkills(job.required, job.preferred, member);
  // With no skills on the profile there's nothing to compare: no score rather than a misleading 0%.
  if (!member.own.length) skills.value = null;
  const role = scoreRole(roleOf(job.title), member.role);
  const exp = scoreExperience(job.minYears, job.maxYears, member.years);
  const location = scoreLocation(job.location, job.workType, member.city);

  const parts = { skills: skills.value, role, experience: exp.value, location };
  let sum = 0;
  let weight = 0;
  for (const [k, v] of Object.entries(parts)) {
    if (v != null) {
      sum += v * WEIGHTS[k];
      weight += WEIGHTS[k];
    }
  }
  // Skills are the core of a match: a job that names none (an open lead, "openings at X") gets no
  // score rather than one made from its title or experience alone (which gave 0% or 100%).
  const jobHasSkills = job.required.length + job.preferred.length > 0;
  const noScoreReason = !member.own.length ? 'profile' : !jobHasSkills ? 'job' : null;
  const score = !noScoreReason && weight ? Math.round((sum / weight) * 100) : null;
  const pct = (v) => (v == null ? null : Math.round(v * 100));

  let profileTip = null;
  if (!member.own.length) profileTip = 'Add your skills to your profile so we can match you accurately.';
  else if (member.years == null && job.minYears != null) profileTip = 'Add your years of experience to your profile for a more accurate score.';

  return {
    score: score == null ? null : Math.max(0, Math.min(100, score)),
    label: score == null ? (noScoreReason === 'job' ? 'No skills listed' : 'Not enough data') : labelFor(score),
    // 'profile' (add skills to your profile) or 'job' (the listing names no skills); null when scored.
    noScoreReason: score == null ? noScoreReason || 'profile' : null,
    breakdown: { skills: pct(parts.skills), role: pct(parts.role), experience: pct(parts.experience), location: pct(parts.location) },
    matchedSkills: skills.matched,
    relatedSkills: skills.related,
    missingSkills: skills.missing,
    missingPreferred: skills.missingPreferred,
    experienceNote: exp.note,
    experienceMet: exp.met,
    requiredYears: job.minYears == null ? null : { min: job.minYears, max: job.maxYears ?? null },
    profileTip,
  };
}

// ─── Jobs as stored ──────────────────────────────────────────────────────────

/**
 * A stored job → the requirements the scorer needs. New jobs store required skills in
 * skillsRequired and all skills in tags; older ones (AI-extracted) are canonicalised here, and a
 * job with no stored skills is read from its description.
 */
export function jobRequirements(job) {
  let required = canonicalList(toList(job.skillsRequired));
  const tags = canonicalList(toList(job.tags));
  let preferred = tags.filter((t) => !required.includes(t));
  const range = parseYearsRange(job.experienceRange);
  let minYears = range ? range.min : job.minExperience ?? null;
  let maxYears = range ? range.max : null;

  if (!required.length && !preferred.length) {
    const extracted = extractJobRequirements({ title: job.title, description: job.jobDescription, experienceRange: job.experienceRange });
    required = extracted.required;
    preferred = extracted.preferred;
    if (minYears == null) [minYears, maxYears] = [extracted.minYears, extracted.maxYears];
  }
  return { title: job.title, required, preferred, minYears, maxYears, location: job.location ?? null, workType: job.workType ?? null };
}

const CHECK_COMPANY_PAGE = "This listing doesn't state an experience requirement; check the company's page before applying.";

/** { matchScore, matchInsight } for a feed card or job detail. */
export function feedMatch(member, job) {
  const req = jobRequirements(job);
  const m = scoreMatch(member, req);
  const external = job.referralType === 'PORTAL_SUBMISSION' || job.referralType === 'INFORMATION_LEAD';
  const noRequirement = req.minYears == null || (req.minYears === 0 && req.maxYears == null);
  return {
    matchScore: m.score,
    matchInsight: {
      label: m.label,
      noScoreReason: m.noScoreReason,
      breakdown: m.breakdown,
      strongSkills: m.matchedSkills,
      relatedSkills: m.relatedSkills,
      missingSkills: m.missingSkills,
      missingPreferred: m.missingPreferred,
      experienceGap: external && noRequirement ? CHECK_COMPANY_PAGE : m.experienceNote,
      experienceMet: external && noRequirement ? null : m.experienceMet,
      requiredYears: m.requiredYears,
      profileTip: m.profileTip,
    },
  };
}
