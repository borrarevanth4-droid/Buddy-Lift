/**
 * Profile details read from a resume's text with rules (the AI reading in lib/aiExtract.js wins): name, mobile number, LinkedIn profile, city,
 * current role and company. Used to fill in the onboarding form; the member checks and corrects
 * everything before it is saved, so a wrong guess is a nuisance, never a silent error. Each field is
 * '' when the resume doesn't show it clearly.
 */

const SECTION_WORDS = /\b(resume|curriculum|vitae|cv|profile|summary|objective|experience|education|skills|contact|address|email|e-mail|phone|mobile|tel|linkedin|github|portfolio|projects?|certifications?|declaration|references?)\b/i;
const ROLE_WORDS = /\b(engineer|developer|programmer|architect|manager|analyst|designer|consultant|lead|intern|scientist|specialist|associate|executive|officer|director|head|administrator|tester|sde|sdet|devops|recruiter|accountant|coordinator|strategist|researcher|technician|founder|co-founder|cto|ceo|cfo|coo|vp|vice president|president|product owner|scrum master|full[\s-]?stack|front[\s-]?end|back[\s-]?end|trainee|freelancer?|partner|advisor|teacher|lecturer|professor)\b/i;
const COMPANY_HINT = /\b(pvt|private|ltd|limited|inc|llc|llp|corp|corporation|co\.|company|technologies|technology|tech|solutions|systems|services|labs?|software|softwares|consulting|consultancy|consultants|infotech|infosystems|global|group|bank|networks|digital|analytics|ventures|studios?|enterprises?|industries|foundation)\b/i;
const WORK_HEADING = /^(work |professional |employment |career |relevant )?(experience|employment|work history|career history|professional background|experience summary)\b/i;
const OTHER_HEADING = /^(education|academic|qualifications?|projects?|personal projects|certifications?|skills|technical skills|key skills|achievements|awards|publications|languages|interests|hobbies|volunteer\w*|extra[\s-]?curricular|declaration|references?|summary|profile|objective|career objective)\b/i;

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
const DATE = `(?:${MONTH}[\\s,'’/-]*|\\d{1,2}\\s*[/.-]\\s*)?(?:(?:19|20)\\d{2}|['’]\\d{2})`;
const DATE_RANGE = new RegExp(`\\(?\\s*${DATE}\\s*(?:-|–|—|to|till|until)\\s*(?:${DATE}|present|current|now|today|till date|to date|ongoing|date)\\s*\\)?`, 'gi');
const LONE_DATE = new RegExp(`\\(?\\b${DATE}\\b\\)?`, 'gi');

// Cities members are likely to list (India first, then common abroad). Spelling variants map to one name.
const CITIES = [
  ['Bengaluru', 'bengaluru|bangalore'], ['Hyderabad', 'hyderabad|secunderabad'], ['Chennai', 'chennai|madras'],
  ['Mumbai', 'mumbai|bombay|navi mumbai|thane'], ['Pune', 'pune'], ['New Delhi', 'new delhi'], ['Delhi', 'delhi'],
  ['Noida', 'noida|greater noida'], ['Gurugram', 'gurugram|gurgaon'], ['Kolkata', 'kolkata|calcutta'],
  ['Ahmedabad', 'ahmedabad'], ['Kochi', 'kochi|cochin|ernakulam'], ['Coimbatore', 'coimbatore'],
  ['Thiruvananthapuram', 'thiruvananthapuram|trivandrum'], ['Jaipur', 'jaipur'], ['Chandigarh', 'chandigarh|mohali'],
  ['Indore', 'indore'], ['Visakhapatnam', 'visakhapatnam|vizag'], ['Vijayawada', 'vijayawada'], ['Guntur', 'guntur'],
  ['Mysuru', 'mysuru|mysore'], ['Mangaluru', 'mangaluru|mangalore'], ['Nagpur', 'nagpur'], ['Lucknow', 'lucknow'],
  ['Bhubaneswar', 'bhubaneswar'], ['Madurai', 'madurai'], ['Tiruchirappalli', 'tiruchirappalli|trichy'],
  ['Warangal', 'warangal'], ['Nellore', 'nellore'], ['Tirupati', 'tirupati'], ['Kakinada', 'kakinada'], ['Rajahmundry', 'rajahmundry|rajamahendravaram'],
  ['Bhopal', 'bhopal'], ['Surat', 'surat'], ['Vadodara', 'vadodara|baroda'], ['Patna', 'patna'], ['Ranchi', 'ranchi'],
  ['Goa', 'goa|panaji'], ['Dehradun', 'dehradun'], ['Kanpur', 'kanpur'], ['Nashik', 'nashik'], ['Hubli', 'hubli|hubballi'],
  ['Remote', 'remote'],
  ['Singapore', 'singapore'], ['Dubai', 'dubai'], ['London', 'london'], ['New York', 'new york'], ['San Francisco', 'san francisco'],
  ['Seattle', 'seattle'], ['Toronto', 'toronto'], ['Sydney', 'sydney'], ['Berlin', 'berlin'], ['Amsterdam', 'amsterdam'],
].map(([name, words]) => [name, new RegExp(`\\b(?:${words})\\b`, 'i')]);

const clean = (s) => String(s || '').replace(/[^\S\n]+/g, ' ').trim();
const stripPunct = (s) => clean(s).replace(/^[\s,;:|•·\-–—()]+|[\s,;:|•·\-–—(]+$/g, '').replace(/\s*\($/, '').trim();
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'.-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());

/** LinkedIn profile URL, from the PDF's clickable links first, then the text. */
export function findLinkedin(text, links = []) {
  const re = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([A-Za-z0-9\-_%]{3,100})/i;
  for (const source of [...links, String(text || '').replace(/linkedin\.com\/in\/\s+/i, 'linkedin.com/in/')]) {
    const m = re.exec(String(source || ''));
    if (m) return `https://www.linkedin.com/in/${m[1].replace(/[-_]+$/, '')}`;
  }
  return '';
}

/** The first mobile number (10–15 digits), as written; '' if none. Date ranges and years don't count. */
export function findPhone(text) {
  const candidates = String(text || '').match(/(?:\(?\+\s?\d{1,3}\)?[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?){1,5}\d{2,5}/g) || [];
  for (const raw of candidates) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    // One unbroken run of digits is a phone number only at 10 digits (or 91 / 0 + 10): not an id.
    if (/^\d+$/.test(raw.trim()) && !/^(?:91|0)?[6-9]\d{9}$/.test(digits)) continue;
    if (/^(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}$/.test(raw.trim())) continue;
    // Indian mobiles: 10 digits starting 6–9, optionally after 91 / 0.
    const local = digits.replace(/^(?:91|0)(?=[6-9]\d{9}$)/, '');
    if (!raw.trim().startsWith('+') && local.length === 10 && !/^[6-9]/.test(local)) continue;
    return clean(raw.replace(/\./g, ' '));
  }
  return '';
}

/** A city named in the resume's header (its first lines), as a tidy name; '' if none. */
export function findLocation(text) {
  const head = String(text || '').split(/\r?\n/).filter((l) => l.trim()).slice(0, 15);
  for (const line of head) {
    if (EDUCATION_LIKE.test(line)) continue;
    for (const [name, re] of CITIES) if (re.test(line)) return name;
  }
  return '';
}
const EDUCATION_LIKE = /\b(university|college|institute|school|b\.?\s?tech|m\.?\s?tech|bachelor|master)\b/i;

/** The member's name: the first header line that looks like 2–4 words of a name. */
export function findName(text) {
  const lines = String(text || '').split(/\r?\n/).map(clean).filter(Boolean).slice(0, 10);
  for (const line of lines) {
    for (const part of line.split(/\s*[|•·]\s*|\s+[–—-]\s+|\s{3,}/)) {
      const words = part
        .replace(/\S+@\S+|https?:\/\/\S+|www\.\S+|\+?\d[\d\s().-]{6,}/g, ' ')
        .replace(/[,;:]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      if (words.length < 2 || words.length > 4) continue;
      if (!words.every((w) => /^\p{L}[\p{L}.'-]{0,29}$/u.test(w))) continue;
      const joined = words.join(' ');
      if (SECTION_WORDS.test(joined) || ROLE_WORDS.test(joined) || COMPANY_HINT.test(joined)) continue;
      if (CITIES.some(([, re]) => re.test(joined))) continue;
      return joined === joined.toUpperCase() || joined === joined.toLowerCase() ? titleCase(joined) : joined;
    }
  }
  return '';
}

const withoutDates = (line) => stripPunct(line.replace(DATE_RANGE, ' ').replace(LONE_DATE, ' '));
const isRole = (s) => ROLE_WORDS.test(s) && s.length <= 80;
const looksLikeCompany = (s) => s && s.length <= 80 && !isRole(s) && !SECTION_WORDS.test(s) && /\p{L}{2}/u.test(s);
const dropCity = (s) => {
  const parts = s.split(/\s*,\s*/);
  while (parts.length > 1 && CITIES.some(([, re]) => re.test(parts[parts.length - 1]))) parts.pop();
  return parts.join(', ');
};
const tidy = (s) => dropCity(stripPunct(s)).slice(0, 120);

/** { designation, company } from one line of a work-experience entry, or null. */
function roleAndCompany(line) {
  const text = withoutDates(line);
  if (!text || text.length > 140) return null;
  // "Software Engineer at Google" / "SDE II @ Amazon"
  const at = /^(.*?)\s+(?:at|@)\s+(.+)$/i.exec(text);
  if (at && isRole(at[1]) && looksLikeCompany(at[2])) return { designation: tidy(at[1]), company: tidy(at[2]) };
  // "Google | Software Engineer", "Software Engineer – Google, Bengaluru"
  const parts = text.split(/\s*[|•·]\s*|\s+[–—-]\s+|\s*,\s+(?=\p{Lu})/u).map(stripPunct).filter(Boolean);
  if (parts.length >= 2) {
    const role = parts.find(isRole);
    const others = parts.filter((p) => p !== role && looksLikeCompany(p) && !CITIES.some(([, re]) => re.test(p)));
    const company = others.find((p) => COMPANY_HINT.test(p)) || others[0];
    if (role && company) return { designation: tidy(role), company: tidy(company) };
  }
  return null;
}

/** { designation, company } of the most recent job; '' for what can't be told. */
export function findCurrentJob(text) {
  const lines = String(text || '').split(/\r?\n/).map(clean).filter(Boolean);
  const out = { designation: '', company: '' };

  // "Currently working at Infosys as a Senior Developer"
  const working = /\b(?:[Cc]urrently|[Pp]resently)\s+(?:working|employed)\s+(?:at|with|in)\s+([A-Z][\w&.' -]{1,60}?)\s+as\s+(?:an?\s+)?([A-Za-z][A-Za-z /-]{2,60}?)(?:[.,;]|\s+(?:with|since|for|and)\b|$)/m.exec(String(text || ''));

  const start = lines.findIndex((l) => l.length <= 40 && WORK_HEADING.test(l));
  if (start >= 0) {
    const block = [];
    for (const line of lines.slice(start + 1, start + 16)) {
      if (line.length <= 40 && OTHER_HEADING.test(line)) break;
      block.push(line);
    }
    const entries = block.filter((l) => !/^\s*[-•·▪◦●○*]\s+/.test(l) && l.length <= 140);
    for (const line of entries) {
      const pair = roleAndCompany(line);
      if (pair) return pair;
    }
    // Role and company on lines of their own, next to each other.
    for (let i = 0; i < entries.length; i++) {
      const role = withoutDates(entries[i]);
      if (!isRole(role) || role.length > 60) continue;
      const near = [entries[i - 1], entries[i + 1]].map((l) => (l ? withoutDates(l) : '')).filter((l) => looksLikeCompany(l) && !CITIES.some(([, re]) => re.test(l) && l.length < 25));
      const company = near.find((l) => COMPANY_HINT.test(l)) || near[0];
      if (company) return { designation: tidy(role), company: tidy(company) };
      if (!out.designation) out.designation = tidy(role);
    }
  }
  if (working) return { designation: tidy(working[2]), company: tidy(working[1]) };

  // Header line under the name ("Senior Software Engineer at Acme", or just the title).
  for (const line of lines.slice(0, 6)) {
    const pair = roleAndCompany(line);
    if (pair) return pair;
    if (!out.designation && isRole(line) && line.length <= 60 && !/\d{4}/.test(line)) out.designation = tidy(line);
  }
  return out;
}

/** Everything the onboarding form asks for that a resume can tell us. */
export function extractResumeDetails(text, links = []) {
  const job = findCurrentJob(text);
  return {
    fullName: findName(text),
    phoneNumber: findPhone(text),
    linkedinUrl: findLinkedin(text, links),
    location: findLocation(text),
    designation: job.designation,
    currentCompany: job.company,
  };
}
