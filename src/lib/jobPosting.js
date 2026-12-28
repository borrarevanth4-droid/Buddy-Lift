/**
 * Reads form fields from the text of a job posting with plain rules; the AI reading
 * (lib/aiExtract.js) is used first and these fill what it leaves out, or everything when AI is off:
 * labelled lines ("Location: Pune"), a few common layouts
 * ("Senior Engineer at Acme", "We're hiring: …") and the same skill/experience extraction used
 * when a job is saved. Anything it can't find is left empty for the poster to fill in.
 */
import { extractJobSkills, extractRequiredYears, parseYearsRange } from '@/lib/extract';

const MAX_TEXT = 20000;
const MAX_LINE = 200;

const LABELS = {
  title: /^(?:job title|job role|title|position|role|designation|opening)\s*[:|–—-]\s*(.+)$/i,
  company: /^(?:company name|company|organi[sz]ation|employer|hiring company)\s*[:|–—-]\s*(.+)$/i,
  location: /^(?:job location|work location|location|city|based in|office)\s*[:|–—-]\s*(.+)$/i,
  experience: /^(?:experience required|work experience|experience|exp\.?|years of experience)\s*[:|–—-]\s*(.+)$/i,
  salary: /^(?:salary range|salary|ctc|compensation|pay|package|stipend)\s*[:|–—-]\s*(.+)$/i,
};

const ROLE_WORD = /\b(engineer|developer|programmer|manager|analyst|designer|scientist|architect|lead|intern|consultant|specialist|administrator|admin|tester|qa|devops|sre|associate|executive|officer|head|director|recruiter|writer|accountant|sde|swe)s?\b/i;
const HIRING = /^(?:we(?:'|’)?re hiring|we are hiring|now hiring|hiring|job opening|opening|vacancy)\s*[:!–—-]?\s*(?:for\s+)?(?:an?\s+)?(.+)$/i;
const IS_HIRING = /^(.{2,60}?)\s+is hiring\b/i;
// LinkedIn job pages: "Google · Hyderabad, Telangana, India · 1 week ago".
const DOT_LINE = /^([^·•]{2,60}?)\s+[·•]\s+(.+)$/;
// The poster's headline on a LinkedIn post: "Talent Acquisition at Flipkart".
const POSTER = /^(?:.{0,40}\b(?:talent acquisition|recruit\w*|hiring|hr|people|human resources)\b.{0,40}?)\s+(?:at|@)\s+(.{2,40})$/i;
// Chat-style messages: "Blusapphire, Hyderabad is looking for experienced SOC analyst L1."
// Optional company (before "is/are/has/have"), then the ask, then the role up to the end of the clause.
const ASK = /(?:^|\b)(?:(.{2,60}?)\s+(?:is|are|has|have)\s+)?(?:urgently\s+)?(?:looking\s+for|searching\s+for|seeking|hiring\s+for|hiring|an?\s+(?:opening|requirement|vacancy)\s+for|(?:opening|openings|requirement|vacancy|vacancies)\s+for)\s+(.{2,100})$/i;
// Where the role ends in a sentence ("… analyst L1 with 2 years", "… engineer who knows …").
const ROLE_END = /\s+(?:with|who|having|to join|to work|for (?:our|the|a|an|their)|in (?:our|the|their)|at (?:our|the)|based|location|salary|ctc|immediate|asap|please|pls|kindly)\b.*$/i;
// Words in front of a role that aren't part of the title.
const ROLE_FILLER = /^(?:(?:an?|the|some|few|\d+|multiple|immediate|experienced|skilled|talented|passionate|good|strong|dynamic|motivated|enthusiastic|freshers?\s+(?:as|for)|candidates?\s+(?:for|as)|people\s+(?:for|as))\s+)+/i;
const NOT_COMPANY = /^(?:we|i|my|our|us|they|he|she|it|this|someone|anyone|team|my company|our company|our team|my team|client|our client|a client|one of (?:our|my) clients?)$/i;
// Short words written in capitals in job titles.
const ACRONYMS = new Set(['soc', 'noc', 'sde', 'swe', 'qa', 'ui', 'ux', 'hr', 'it', 'sre', 'ai', 'ml', 'ios', 'sap', 'erp', 'crm', 'seo', 'bi', 'etl', 'dba', 'ba', 'pm', 'vapt', 'iam', 'grc', 'gtm', 'mis', 'bpo', 'kyc', 'aml', 'l1', 'l2', 'l3', 'ii', 'iii', 'iv', 'vp', 'cto', 'ceo', 'cfo', 'aws', 'gcp', 'api', 'sql', 'tl']);
// Chat timestamps and ticks from screenshots ("2:29 pm", "12:05 ✓✓").
const NOISE_LINE = /^(?:\d{1,2}[:.]\d{2}\s?(?:am|pm)?)?\s*[✓✔]*$/i;

const ABOUT = /^about\s+(?!the role|the job|the position|the team|this role|you|us\b|the opportunity)(?:the\s+)?(.{2,60})$/i;

// Cities people post jobs in most often; matched as whole words, written back in this spelling.
const CITIES = [
  'Bengaluru', 'Bangalore', 'Hyderabad', 'Chennai', 'Pune', 'Mumbai', 'Navi Mumbai', 'New Delhi', 'Delhi', 'Noida',
  'Gurugram', 'Gurgaon', 'Kolkata', 'Ahmedabad', 'Kochi', 'Trivandrum', 'Thiruvananthapuram', 'Jaipur', 'Chandigarh',
  'Coimbatore', 'Indore', 'Mysuru', 'Mysore', 'Visakhapatnam', 'Vizag', 'Bhubaneswar', 'Nagpur', 'Lucknow',
  'Singapore', 'Dubai', 'London', 'Berlin', 'Amsterdam', 'Toronto', 'New York', 'San Francisco', 'Seattle', 'Remote',
];
const CITY_RE = new RegExp(`\\b(${CITIES.map((c) => c.replace(/ /g, '\\s')).sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi');
const HAS_CITY = new RegExp(CITY_RE.source, 'i');

const MONEY = '(?:₹|rs\\.?|inr|\\$|usd|€|£)';
const AMOUNT = '\\d[\\d,]{0,12}(?:\\.\\d{1,2})?\\s?(?:k|l|lpa|lakhs?|lacs?|cr|crores?)?';
const SALARY_RES = [
  new RegExp(`${MONEY}\\s?${AMOUNT}(?:\\s?(?:-|–|—|to)\\s?${MONEY}?\\s?${AMOUNT})?(?:\\s?(?:lpa|per annum|p\\.a\\.|/yr|per year|per month|/month|ctc))?`, 'i'),
  /\b\d{1,3}(?:\.\d{1,2})?\s?(?:-|–|—|to)\s?\d{1,3}(?:\.\d{1,2})?\s?(?:lpa|lakhs?|lacs?|l\b|cr)/i,
  /\b\d{1,3}(?:\.\d{1,2})?\s?(?:lpa|lakhs? per annum)/i,
];

// "hr@acme.com", also when OCR puts spaces around "@" or "." ("hr @ acme . com").
const EMAIL = /[a-z0-9._%+-]{1,64} ?@ ?[a-z0-9-]{1,63}(?: ?\. ?[a-z0-9-]{1,63})* ?\. ?[a-z]{2,24}\b/gi;

/** The first contact email in the posting text, or ''. */
export function findEmail(text) {
  for (const m of String(text || '').matchAll(EMAIL)) {
    const email = m[0].replace(/\s+/g, '').toLowerCase();
    if (email.length <= 254 && !/\.(png|jpe?g|gif|webp|svg)$/.test(email)) return email;
  }
  return '';
}

const clean = (s, max = 120) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s•·*|:–—-]+|[\s•·*|:,;!–—-]+$/g, '').slice(0, max).trim();
// Hashtags at the start of a line ("#hiring We are hiring…") are dropped before matching layouts.
const dropTags = (line) => line.replace(/^(?:#\w+\s*)+/, '');

/** "3-5 years" / "5+ years" / "Fresher" from a parsed range, or ''. */
function formatYears(range) {
  if (!range) return '';
  if (range.min === 0 && range.max === 0) return 'Fresher';
  return range.max != null ? `${range.min}-${range.max} years` : `${range.min}+ years`;
}

/**
 * Splits "Senior Engineer at Acme" / "Senior Engineer @ Acme" into title and company. A dash is
 * left alone: "Associate Consultant - SAP" and "SDE 2 - Backend" are whole titles.
 */
function splitTitle(line) {
  const m = /^(.{2,80}?)\s+(?:at|@)\s+(.{2,60})$/i.exec(line);
  if (m && ROLE_WORD.test(m[1]) && !ROLE_WORD.test(m[2])) return { title: clean(m[1]), company: clean(m[2]) };
  return { title: clean(line), company: '' };
}

// Photos often read "lpa" as "Ipa", "1pa" or "|pa"; fix that before looking for amounts.
const fixLpa = (text) => text.replace(/(\d\s?)[I1|]pa\b/g, '$1lpa').replace(/(\d\s?)[I1|](akhs?|acs?)\b/g, '$1l$2');

function findSalary(lines) {
  // Also across line breaks: OCR wraps "Salary would be" / "8-12 lpa" onto separate lines.
  for (const line of [...lines, lines.join(' ')]) {
    for (const re of SALARY_RES) {
      const m = re.exec(fixLpa(line));
      if (m) return clean(m[0], 60).replace(/\blpa\b/i, 'LPA');
    }
  }
  return '';
}

/** "soc analyst l1" → "SOC Analyst L1"; words already written with capitals are kept. */
function tidyTitle(title) {
  return title
    .split(' ')
    .map((w) => {
      if (/[A-Z]/.test(w)) return w;
      if (ACRONYMS.has(w.toLowerCase())) return w.toUpperCase();
      if (/^(of|in|at|to|and|for|on|the)$/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

const CITY_SUFFIX = new RegExp(`\\s*(?:,|\\s-\\s|\\s+in\\s+|\\s+at\\s+)\\s*(?:${CITIES.map((c) => c.replace(/ /g, '\\s')).join('|')})\\b.*$`, 'i');

/** "Blusapphire, Hyderabad" / "Acme (Pune)" / "Acme in Pune" / "Hi all, Acme" → "Acme". */
function tidyCompany(name) {
  const c = clean(
    clean(name, 80)
      .replace(/^(?:hi|hello|hey)(?:\s+(?:all|everyone|guys|team|folks))?[,!\s]+/i, '')
      .replace(/\s*\([^)]*\)\s*$/, '')
      .replace(CITY_SUFFIX, ''),
    60,
  );
  // A company name is short; anything longer or with separators is the end of another line.
  if (!c || NOT_COMPANY.test(c) || ROLE_WORD.test(c) || c.split(' ').length > 5 || /[•·|]/.test(c)) return '';
  return c;
}

/**
 * Title and company from a sentence such as "Blusapphire, Hyderabad is looking for experienced SOC
 * analyst L1." or "We have an opening for a Java developer with 3 years". Null if there's none.
 */
function findAsk(lines) {
  const sentences = lines
    .join(' ')
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim().replace(/[.!?]+$/, ''))
    .filter(Boolean);
  for (const sentence of sentences) {
    const m = ASK.exec(sentence);
    if (!m) continue;
    const role = clean(m[2].replace(ROLE_END, '').replace(/[,;:(].*$/, '').replace(ROLE_FILLER, ''), 80);
    if (!role || !ROLE_WORD.test(role) || role.split(' ').length > 8) continue;
    const split = splitTitle(role);
    return { title: tidyTitle(split.title), company: tidyCompany(m[1] || split.company || '') };
  }
  return null;
}

function findLocation(text) {
  const seen = new Map();
  for (const m of text.matchAll(CITY_RE)) {
    const name = CITIES.find((c) => c.toLowerCase() === m[1].replace(/\s+/g, ' ').toLowerCase()) || m[1];
    if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
    if (seen.size === 3) break;
  }
  return [...seen.values()].join(', ');
}

/** { title, company, location, experienceRange, salaryRange, contactEmail, skills } from posting text. */
export function parsePostingText(rawText) {
  const text = String(rawText || '').slice(0, MAX_TEXT);
  const lines = text.split(/\r?\n/).map((l) => clean(l, MAX_LINE)).filter((l) => l && !NOISE_LINE.test(l));
  const out = { title: '', company: '', location: '', experienceRange: '', salaryRange: '', contactEmail: '', skills: [] };
  if (!lines.length) return out;

  // 1. Labelled lines win (the first of each label).
  const label = {};
  for (const line of lines) {
    for (const [field, re] of Object.entries(LABELS)) {
      const m = label[field] === undefined && re.exec(line);
      if (m) { label[field] = clean(m[1]); break; }
    }
  }
  if (label.title) {
    const split = splitTitle(label.title);
    out.title = split.title;
    out.company = label.company || split.company;
  } else if (label.company) out.company = label.company;
  if (label.location) out.location = label.location;
  if (label.experience) out.experienceRange = formatYears(parseYearsRange(label.experience)) || clean(label.experience, 50);
  if (label.salary) out.salaryRange = clean(label.salary, 60);

  // 2. Common layouts near the top of the posting.
  const top = lines.slice(0, 8);
  if (!out.title) {
    for (const raw of top) {
      const line = dropTags(raw);
      const hiring = HIRING.exec(line);
      const candidate = hiring ? hiring[1] : line;
      if (!hiring && ASK.test(candidate.replace(/[.!?]+$/, ''))) continue; // a sentence ("Looking for a …"): step 2b
      if (ROLE_WORD.test(candidate) && candidate.length <= 80 && candidate.split(' ').length <= 10) {
        const split = splitTitle(candidate);
        out.title = split.title;
        if (!out.company && split.company) out.company = tidyCompany(split.company) || split.company;
        break;
      }
    }
  }
  // 2b. A chat message or sentence: "Acme, Hyderabad is looking for an experienced SOC analyst L1".
  // Its company is used only if the layouts below don't find one.
  const ask = !out.title || !out.company ? findAsk(lines.map(dropTags)) : null;
  if (ask && !out.title) out.title = ask.title;
  if (!out.company) {
    for (const line of lines.map(dropTags)) {
      const m = IS_HIRING.exec(line) || ABOUT.exec(line);
      // "Hi all, Zoho is hiring" → "Zoho"
      if (m && !ROLE_WORD.test(m[1])) { out.company = tidyCompany(m[1]) || clean(m[1], 60); break; }
    }
  }
  if (!out.company) {
    for (const line of top) {
      const dot = DOT_LINE.exec(line);
      if (dot && !ROLE_WORD.test(dot[1]) && (HAS_CITY.test(dot[2]) || /\b(ago|remote|hybrid|on-?site|applicants?)\b/i.test(dot[2]))) {
        out.company = clean(dot[1], 60);
        break;
      }
      const poster = POSTER.exec(line);
      if (poster) { out.company = clean(poster[1], 60); break; }
    }
  }
  if (!out.company && ask?.company) out.company = ask.company;

  // 3. Search the whole text for the rest.
  if (!out.location) out.location = findLocation(text);
  if (!out.experienceRange) out.experienceRange = formatYears(extractRequiredYears(text));
  if (!out.salaryRange) out.salaryRange = findSalary(lines);
  out.contactEmail = findEmail(text);

  // The poster's own headline ("Talent Acquisition at Flipkart") isn't part of the job.
  const jobText = lines.filter((l) => !POSTER.test(l)).join('\n');
  const { required, preferred } = extractJobSkills(out.title, jobText);
  out.skills = [...required, ...preferred];
  return out;
}
