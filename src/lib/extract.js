/**
 * Deterministic text extraction for matching (the rules behind the AI, lib/aiExtract.js): skills, required vs nice-to-have skills in a
 * job description, years of experience in a resume, and years a job asks for. These run when a
 * job is saved or a resume is uploaded, and the results are stored, so reading the feed only does
 * cheap set comparisons.
 */
import { ALIASES, MAX_ALIAS_WORDS, SKILLS, phraseKey, tokenize } from '@/lib/skillTaxonomy';

// Email addresses and links name no skills ("hr@acme.com", "careers.java-shop.com"): left out.
const EMAILS_AND_LINKS = /\S+@\S+|\bhttps?:\/\/\S+|\bwww\.\S+/gi;
// "No Java required", "without Python", "Java is not required": the skill is ruled out, not asked for.
const NEGATED_BEFORE = new Set(['no', 'not', 'without', 'non']);
const NOT_NEEDED_AFTER = /^(?:is |are )?(?:not|isn't|aren't) (?:required|needed|necessary|mandatory)\b|^(?:not required|not needed)\b/;

function negated(tokens, m) {
  if (NEGATED_BEFORE.has(tokens[m.start - 1])) return true;
  return NOT_NEEDED_AFTER.test(tokens.slice(m.end, m.end + 4).join(' '));
}

/** Canonical skills mentioned in the text, in order of first mention. */
export function extractSkills(text) {
  const tokens = tokenize(String(text || '').replace(EMAILS_AND_LINKS, ' '));
  return [...new Set(skillMentions(tokens).filter((m) => !negated(tokens, m)).map((m) => m.name))];
}

/** Every skill mention in a token list: { name, start, end } (token positions, end exclusive). */
function skillMentions(tokens) {
  const found = [];
  for (let i = 0; i < tokens.length; ) {
    let matched = 0;
    // Longest phrase first, so "react native" wins over "react".
    for (let n = Math.min(MAX_ALIAS_WORDS, tokens.length - i); n > 0; n--) {
      const name = ALIASES.get(tokens.slice(i, i + n).join(' '));
      if (name) {
        found.push({ name, start: i, end: i + n });
        matched = n;
        break;
      }
    }
    i += matched || 1;
  }
  return found;
}

const canonicalCache = new Map();

/**
 * One stored skill string → its canonical name ("reactjs" → "React"). Strings the dictionary
 * doesn't know are kept as written (trimmed), so older AI-extracted skills still compare.
 */
export function canonicalSkill(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  if (canonicalCache.has(text)) return canonicalCache.get(text);
  let name = ALIASES.get(phraseKey(text));
  if (!name) {
    const inside = extractSkills(text);
    name = inside.length === 1 ? inside[0] : text;
  }
  if (canonicalCache.size > 5000) canonicalCache.clear();
  canonicalCache.set(text, name);
  return name;
}

/** Canonical, de-duplicated list. */
export function canonicalList(list) {
  const out = [];
  const seen = new Set();
  for (const raw of list || []) {
    const name = canonicalSkill(raw);
    const key = name.toLowerCase();
    if (name && !seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

export const isKnownSkill = (name) => SKILLS.has(name);

// ─── Job descriptions ────────────────────────────────────────────────────────

// Section headings are matched against the WHOLE heading (lower-case, punctuation removed), so a
// bullet such as "Good communication skills" or "Experience with Kafka is preferred" never
// switches the section: only "Nice to have", "Preferred qualifications", "Requirements" etc. do.
const OPTIONAL_HEADING = new RegExp(
  '^(?:(?:additional|other|preferred|desired|bonus|extra) )?'
  + '(?:(?:nice|good|great) to haves?|preferred|desired|desirable|bonus|optional|plus|added advantages?|extra credit'
  + '|would be a plus|it would be (?:a plus|great) if you have|bonus points?(?: if you have)?|plus points?)'
  + '(?: (?:skills?|qualifications?|requirements?|experience|points?|but not required|not mandatory))*$',
);
const REQUIRED_HEADING = new RegExp(
  '^(?:(?:key|basic|minimum|technical|tech|core|required|mandatory|must have|primary|essential|job|your|the|our) )*'
  + '(?:requirements?|required|qualifications?|must haves?|responsibilities|skills?(?: required| needed)?|skill ?set'
  + '|what you ?(?:ll|will)? (?:bring|need|do)|what we ?(?:re|are) looking for|who you are|about you|tech stack'
  + '|about the (?:role|job|position)|the role|role|job description|jd|eligibility(?: criteria)?|experience(?: required)?)$',
);
const OPTIONAL_INLINE = /\b(is a plus|are a plus|a plus|nice to have|good to have|preferred|bonus|advantageous|added advantage|optional)\b/i;
const BULLET = /^\s*(?:[-•·▪◦●○–—>]|\*(?!\*)|\d{1,2}[.)])\s+/;

const headingKey = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** 'optional' / 'required' when the text is a section heading, else null. */
function headingKind(text) {
  const key = headingKey(text);
  if (!key || key.split(' ').length > 8) return null;
  if (OPTIONAL_HEADING.test(key)) return 'optional';
  if (REQUIRED_HEADING.test(key)) return 'required';
  return null;
}

/**
 * { required, preferred } skills from a job title and description. Lines under a "Nice to have" /
 * "Preferred" heading, or that say "... is a plus", count as preferred; everything else (and the
 * title) as required. In "A or B", B is an alternative and counts as preferred. A skill mentioned
 * as both counts as required.
 */
export function extractJobSkills(title, description) {
  const required = [...extractSkills(title)];
  const preferred = [];
  let optionalSection = false;
  for (const line of String(description || '').split(/\r?\n|(?<=[.;])\s+(?=[A-Z])/)) {
    let trimmed = line.trim();
    if (!trimmed) continue;
    // A heading is a line of its own ("Nice to have:", "## Requirements", "**Preferred**"), or the
    // label before a colon ("Nice to have: Kafka, Docker"). A bullet is only a heading if it ends in ":".
    const bare = trimmed.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
    const colon = bare.indexOf(':');
    const ownLine = !BULLET.test(trimmed) || /:\s*$/.test(bare);
    const kind = ownLine ? headingKind(bare.replace(BULLET, '').replace(/:\s*$/, '')) : null;
    const labelKind = !kind && colon > 0 ? headingKind(bare.slice(0, colon).replace(BULLET, '')) : null;
    if (kind || labelKind) optionalSection = (kind || labelKind) === 'optional';
    if (kind) continue; // nothing but the heading on this line
    if (labelKind) trimmed = bare.slice(colon + 1);
    const target = optionalSection || OPTIONAL_INLINE.test(trimmed) ? preferred : required;
    const tokens = tokenize(trimmed.replace(EMAILS_AND_LINKS, ' '));
    const mentions = skillMentions(tokens).filter((m) => !negated(tokens, m));
    mentions.forEach((m, i) => {
      // "Angular or React": the first is required, the alternatives only nice-to-have.
      const prev = mentions[i - 1];
      const between = prev ? tokens.slice(prev.end, m.start).join(' ') : '';
      const alternative = prev && (between === 'or' || between === 'and or' || between === 'either');
      (alternative ? preferred : target).push(m.name);
    });
  }
  const req = [...new Set(required)];
  const reqSet = new Set(req);
  return { required: req, preferred: [...new Set(preferred)].filter((s) => !reqSet.has(s)) };
}

const YEARS = '(?:years?|yrs?)';

/**
 * Lower-case text with every run of spaces/tabs squeezed to one space (newlines kept). The patterns
 * below allow optional spaces in several places; without this, a long run of spaces in a pasted job
 * or resume makes them backtrack for seconds and blocks the server.
 */
const squeeze = (text) => String(text || '').toLowerCase().replace(/[^\S\n]+/g, ' ');
// A number standing on its own: not part of "2024", "L5", "v2" or "401k".
const NUM = '(?<![\\w.])(\\d{1,2})(?:\\.\\d+)?(?![\\d])';

/**
 * True when the years at `index` describe someone other than the candidate or role: "our company
 * has 25 years of experience", "a firm with over 20 years", "in business for 30 years".
 */
function aboutOthers(text, index) {
  const before = text.slice(0, index);
  const sentence = before.slice(Math.max(before.lastIndexOf('.'), before.lastIndexOf('\n'), before.lastIndexOf(';'), before.lastIndexOf('!')) + 1);
  const amount = '(?:(?:over|more than|nearly|almost|about|around|a|an|combined|collective|cumulative|rich)\\s+)*$';
  // "a company with 20 years", "we have 25 years"; a team only when it *has* them ("join a team
  // with 3+ years of experience" usually describes the candidate).
  return new RegExp(`\\b(?:we|we've|company|companies|organi[sz]ations?|firm|agency|brand|business|founders?|clients?|startup|enterprise)\\s+(?:(?:has|have|had|with|brings?|boasts?|having|that has|which has)\\s+)+${amount}`).test(sentence)
    || new RegExp(`\\b(?:team|group)\\s+(?:(?:has|have|brings?|boasts?|that has|which has)\\s+)+${amount}`).test(sentence)
    || /\b(?:in business|in operation|in the industry|legacy|track record|heritage|founded|established|serving)\b[^.\n]*$/.test(sentence);
}

const toYears = (n, unit) => (unit && unit.startsWith('m') ? Math.floor(Number(n) / 12) : Number(n));

/**
 * The experience a poster typed (free text): "3-5 years" → {min:3,max:5}; "5+", "5+ yrs",
 * "minimum 5" → {min:5,max:null}; "Fresher" → {min:0,max:0}. Numbers that aren't years ("2024
 * batch", "Senior (L5)", "SDE 2") give null rather than a wrong requirement.
 */
export function parseYearsRange(text) {
  const s = squeeze(text).replace(/\s+/g, ' ').replace(/[–—]/g, '-').trim().slice(0, 200);
  if (!s || s.includes('not specified')) return null;
  if (/\b(fresher|freshers|entry[\s-]level|no experience|0 experience)\b/.test(s) && !/\d+\s*\+/.test(s)) return { min: 0, max: 0 };
  const UNIT = '(years?|yrs?|y\\b|months?|mos?\\b)?';
  let m = new RegExp(`${NUM}\\s*\\+?\\s*(?:years?|yrs?)?\\s*(?:-|to)\\s*${NUM}\\s*\\+?\\s*${UNIT}`).exec(s);
  if (m) {
    const [min, max] = [toYears(m[1], m[3]), toYears(m[2], m[3])];
    if (max >= min) return { min, max };
  }
  for (m of s.matchAll(new RegExp(`${NUM}\\s*(\\+)?\\s*${UNIT}`, 'g'))) {
    const n = toYears(m[1], m[3]);
    const counted = m[2] || m[3] || /^\d{1,2}(\.\d+)?$/.test(s) || /\b(min|minimum|at least|atleast|over|more than) ?$/.test(s.slice(Math.max(0, m.index - 12), m.index));
    if (counted && n <= 40) return { min: n, max: null };
  }
  return null;
}

/**
 * Years of experience a job description asks for, from its first experience statement
 * ("3-5 years of experience", "minimum 4 years", "5+ yrs exp"), or null. Statements about the
 * company ("we have 25 years of experience") are skipped.
 */
export function extractRequiredYears(description) {
  const text = squeeze(description);
  const patterns = [
    new RegExp(`${NUM}\\s*\\+?\\s*(?:-|–|—|to)\\s*${NUM}\\s*\\+?\\s*${YEARS}[^.\\n]{0,60}?\\b(?:experience|exp)\\b`, 'g'),
    new RegExp(`(?:minimum|min\\.?|at least|atleast)\\s*(?:of\\s*)?${NUM}\\s*\\+?\\s*${YEARS}`, 'g'),
    new RegExp(`${NUM}\\s*\\+?\\s*${YEARS}[^.\\n]{0,60}?\\b(?:experience|exp)\\b`, 'g'),
    new RegExp(`\\b(?:experience|exp)\\b[^.\\n]{0,30}?${NUM}\\s*\\+?\\s*${YEARS}`, 'g'),
  ];
  let best = null;
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const range = m[2] !== undefined && re === patterns[0]
        ? { min: Number(m[1]), max: Number(m[2]) }
        : { min: Number(m[1]), max: null };
      if (range.min > 40 || (range.max != null && range.max < range.min) || aboutOthers(text, m.index)) continue;
      // The statement that appears first in the text is the main requirement.
      if (!best || m.index < best.index) best = { ...range, index: m.index };
      break;
    }
  }
  return best ? { min: best.min, max: best.max } : null;
}

/** Everything matching needs from a job; stored on the job when it is posted or edited. */
export function extractJobRequirements({ title, description, experienceRange }) {
  const { required, preferred } = extractJobSkills(title, description);
  const years = parseYearsRange(experienceRange) ?? extractRequiredYears(description);
  return { required, preferred, minYears: years ? years.min : null, maxYears: years ? years.max : null };
}

// ─── Resumes ─────────────────────────────────────────────────────────────────

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
// Year: "2021", or "'21" / "’21" after a month ("Jan '21"). Month and year may be joined by
// a space, comma, dot, hyphen or slash ("Jan 2021", "Jan-2021", "Jan/2021").
const DATE = `(?:${MONTH}[\\s,'’/-]*|(\\d{1,2})\\s*[/.-]\\s*)?((?:19|20)\\d{2}|['’]\\d{2})(?!\\d)`;
const RANGE = new RegExp(`${DATE}\\s*(?:-|–|—|to|till|until)\\s*(?:${DATE}|(present|current|now|today|till date|to date|ongoing|date))`, 'gi');

const WORK_HEADING = /^(work |professional |employment |career )?(experience|employment|work history|career history|professional background)\b/i;
const OTHER_HEADING = /^(education|academic|qualifications?|projects?|personal projects|certifications?|skills|technical skills|achievements|awards|publications|languages|interests|hobbies|volunteer\w*|extra[\s-]?curricular)\b/i;
const EDUCATION_LINE = /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b|m\.?\s?e\b|b\.?\s?sc|m\.?\s?sc|bca|mca|mba|bachelor|master|ph\.?d|university|college|school|institute|degree|diploma|cgpa|gpa|percentage|class x|class xii|hsc|ssc|intermediate)\b/i;
const INTERN_LINE = /\b(intern|internship|trainee|apprentice)\b/i;

const monthIndex = (monthWord, monthNum, year) => {
  let m = 0;
  if (monthWord) m = MONTHS[monthWord.toLowerCase().slice(0, 4)] ?? MONTHS[monthWord.toLowerCase().slice(0, 3)] ?? 0;
  else if (monthNum) m = Math.min(11, Math.max(0, Number(monthNum) - 1));
  return yearOf(year) * 12 + m;
};

/** "2021" → 2021; "'21" → 2021 ("'98" → 1998: two-digit years after next year are the 1900s). */
function yearOf(text) {
  const digits = String(text).replace(/\D/g, '');
  if (digits.length === 4) return Number(digits);
  const n = Number(digits);
  return n <= (new Date().getFullYear() % 100) + 1 ? 2000 + n : 1900 + n;
}

/** Total years from the job date ranges in the work-experience part of a resume (overlaps merged). */
export function yearsFromDateRanges(text, now = new Date()) {
  const lines = String(text || '').replace(/[^\S\n]+/g, ' ').split(/\r?\n/);
  const hasWorkHeading = lines.some((l) => l.trim().length <= 40 && WORK_HEADING.test(l.trim()));
  const nowIndex = now.getFullYear() * 12 + now.getMonth();
  const spans = [];
  let section = 'none';
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length <= 40 && WORK_HEADING.test(line)) section = 'work';
    else if (line.length <= 40 && OTHER_HEADING.test(line)) section = 'other';
    const counts = hasWorkHeading ? section === 'work' : section !== 'other';
    if (!counts || EDUCATION_LINE.test(line) || INTERN_LINE.test(line)) continue;
    for (const m of line.matchAll(RANGE)) {
      const start = monthIndex(m[1], m[2], m[3]);
      const end = m[7] ? nowIndex : monthIndex(m[4], m[5], m[6]);
      if (yearOf(m[3]) < 1970 || start > nowIndex || end < start || end - start > 45 * 12) continue;
      spans.push([start, Math.min(end, nowIndex)]);
    }
  }
  if (!spans.length) return null;
  spans.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [curStart, curEnd] = spans[0];
  for (const [s, e] of spans.slice(1)) {
    if (s <= curEnd) curEnd = Math.max(curEnd, e);
    else {
      total += curEnd - curStart;
      [curStart, curEnd] = [s, e];
    }
  }
  total += curEnd - curStart;
  return Math.floor((total + 3) / 12); // 9+ months rounds up to a year
}

/** Years the candidate states ("5+ years of experience"); the largest such claim, or null. */
export function statedYears(text) {
  const s = squeeze(text);
  const re = new RegExp(`(\\d{1,2})(?:\\.\\d+)?\\s*\\+?\\s*${YEARS}(?:\\s+and\\s+\\d{1,2}\\s+months?)?\\s+(?:of\\s+)?(?:[a-z.+#-]+\\s+){0,3}?(?:experience|exp)\\b`, 'g');
  let best = null;
  for (const m of s.matchAll(re)) {
    const n = Number(m[1]);
    // "…join a company with 20 years of experience" is about the company, not the candidate.
    if (n <= 45 && !aboutOthers(s, m.index) && (best == null || n > best)) best = n;
  }
  if (best == null && /\b(fresher|fresh graduate|recent graduate)\b/.test(s)) return 0;
  return best;
}

/** { skills, yearsOfExperience } from resume text; years is null when the resume doesn't say. */
export function extractResumeProfile(text, now = new Date()) {
  return {
    skills: extractSkills(text).slice(0, 40),
    yearsOfExperience: statedYears(text) ?? yearsFromDateRanges(text, now),
  };
}
