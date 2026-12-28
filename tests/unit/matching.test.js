import { describe, expect, it } from 'vitest';
import {
  canonicalSkill, extractJobRequirements, extractJobSkills, extractRequiredYears, extractResumeProfile,
  extractSkills, parseYearsRange, statedYears, yearsFromDateRanges,
} from '@/lib/extract';
import { feedMatch, jobRequirements, memberContext, scoreLocation, scoreMatch, searchKeys } from '@/lib/matching';
import { jobSkillFields } from '@/lib/jobs';
import { ALIASES, SKILLS, tokenize } from '@/lib/skillTaxonomy';

describe('skill dictionary', () => {
  it('only links to skills that exist', () => {
    for (const s of SKILLS.values()) {
      for (const other of [...s.implies, ...s.related]) expect(SKILLS.has(other), `${s.name} → ${other}`).toBe(true);
    }
  });

  it('has no alias claimed by two skills', () => {
    const owners = new Map();
    for (const s of SKILLS.values()) {
      for (const a of s.aliases) {
        const key = tokenize(a).join(' ');
        if (owners.has(key) && owners.get(key) !== s.name) expect.fail(`"${a}" is an alias of both ${owners.get(key)} and ${s.name}`);
        owners.set(key, s.name);
      }
    }
  });

  it('does not treat ambiguous words as skills', () => {
    for (const word of ['go', 'c', 'r', 'rest', 'express', 'spring', 'safe', 'embedded']) expect(ALIASES.has(word), word).toBe(false);
  });
});

describe('skill extraction', () => {
  it('finds skills written in different ways', () => {
    expect(extractSkills('Strong in ReactJS, node js, Postgres, k8s and CI/CD. React-based UIs.')).toEqual([
      'React', 'Node.js', 'PostgreSQL', 'Kubernetes', 'CI/CD',
    ]);
    expect(extractSkills('C++, C#, .NET Core and Objective-C')).toEqual(['C++', 'C#', '.NET', 'Objective-C']);
  });

  it('prefers the longest phrase and ignores ordinary words', () => {
    expect(extractSkills('Built apps in React Native')).toEqual(['React Native']);
    expect(extractSkills("Let's go to the rest of the team, express yourself in spring")).toEqual([]);
    expect(extractSkills('Golang microservices with gRPC')).toEqual(['Go', 'Microservices', 'gRPC']);
  });

  it('canonicalises stored skill names, keeping unknown ones', () => {
    expect(canonicalSkill('reactjs')).toBe('React');
    expect(canonicalSkill('Amazon Web Services')).toBe('AWS');
    expect(canonicalSkill('Strong Java skills')).toBe('Java');
    expect(canonicalSkill('Underwater Basket Weaving')).toBe('Underwater Basket Weaving');
  });
});

describe('job requirements', () => {
  const jd = [
    'Senior Frontend Engineer',
    'Requirements:',
    '- 3-5 years of experience building web apps with React and TypeScript',
    '- Solid CSS skills',
    'Nice to have:',
    '- Next.js',
    '- GraphQL',
    'Experience with Docker is a plus.',
  ].join('\n');

  it('separates required from nice-to-have skills', () => {
    expect(extractJobSkills('Frontend Engineer', jd)).toEqual({
      required: ['React', 'TypeScript', 'CSS'],
      preferred: ['Next.js', 'GraphQL', 'Docker'],
    });
  });

  it('reads the experience requirement', () => {
    expect(extractRequiredYears(jd)).toEqual({ min: 3, max: 5 });
    expect(extractRequiredYears('Minimum 4 years in backend roles')).toEqual({ min: 4, max: null });
    expect(extractRequiredYears('You have 5+ yrs exp with Java')).toEqual({ min: 5, max: null });
    expect(extractRequiredYears('Great team, free lunch')).toBeNull();
    expect(parseYearsRange('2-4 years')).toEqual({ min: 2, max: 4 });
    expect(parseYearsRange('Fresher')).toEqual({ min: 0, max: 0 });
    expect(parseYearsRange('Not specified')).toBeNull();
  });

  it('prefers the experience field over the description', () => {
    expect(extractJobRequirements({ title: 'Engineer', description: jd, experienceRange: '6+ years' })).toMatchObject({ minYears: 6, maxYears: null });
  });
});

describe('resume extraction', () => {
  const now = new Date('2026-11-01');
  const resume = [
    'Asha Rao',
    'Frontend Engineer',
    'Experience',
    'Acme Corp — Software Engineer   Jan 2021 - Present',
    'Built dashboards in React, Redux and TypeScript.',
    'Globex — Junior Developer   Jun 2019 – Dec 2020',
    'Software Intern, Initech  May 2018 - Aug 2018',
    'Education',
    'B.Tech Computer Science, 2015 - 2019',
    'Skills',
    'JavaScript, Node.js, Git',
  ].join('\n');

  it('adds up work date ranges, skipping education and internships', () => {
    // Jun 2019 → Nov 2026 continuous = 89 months → 7 years
    expect(yearsFromDateRanges(resume, now)).toBe(7);
  });

  it('uses what the candidate states when they state it', () => {
    expect(statedYears('Engineer with 4+ years of experience in fintech')).toBe(4);
    expect(statedYears('Fresher looking for opportunities')).toBe(0);
    expect(statedYears('No numbers here')).toBeNull();
  });

  it('builds a profile', () => {
    const p = extractResumeProfile(resume, now);
    expect(p.yearsOfExperience).toBe(7);
    expect(p.skills).toEqual(expect.arrayContaining(['React', 'Redux', 'TypeScript', 'JavaScript', 'Node.js', 'Git']));
  });
});

describe('scoring', () => {
  const job = { title: 'Senior Frontend Engineer', required: ['React', 'TypeScript', 'CSS'], preferred: ['Next.js', 'GraphQL'], minYears: 3, maxYears: 5 };

  it('gives a perfect fit a perfect score', () => {
    const m = memberContext({ skills: ['React', 'TypeScript', 'CSS', 'Next.js', 'GraphQL'], designation: 'Frontend Developer', yearsOfExperience: 4 });
    const r = scoreMatch(m, job);
    expect(r.score).toBe(100);
    expect(r.breakdown).toEqual({ skills: 100, role: 100, experience: 100, location: null });
    expect(r.label).toBe('Excellent match');
    expect(r.experienceMet).toBe(true);
  });

  it('credits implied skills fully and substitutes half', () => {
    // Next.js implies React (and JavaScript); Vue.js is a substitute for React only when React is missing.
    const m = memberContext({ skills: ['Next.js'], designation: 'Frontend Engineer', yearsOfExperience: 3 });
    const r = scoreMatch(m, { title: 'Frontend Engineer', required: ['React', 'JavaScript'], preferred: [], minYears: null, maxYears: null });
    expect(r.matchedSkills).toEqual(['React', 'JavaScript']);
    const v = scoreMatch(memberContext({ skills: ['Vue.js'] }), { title: 'X', required: ['React'], preferred: [], minYears: null, maxYears: null });
    expect(v.relatedSkills).toEqual([{ skill: 'React', via: 'Vue.js' }]);
    expect(v.breakdown.skills).toBe(50);
  });

  it('weights nice-to-have skills at half', () => {
    const m = memberContext({ skills: ['React', 'TypeScript', 'CSS'], designation: 'Frontend Engineer', yearsOfExperience: 4 });
    const r = scoreMatch(m, job);
    // required 3/3, preferred: Next.js half credit via React (0.5 x 0.5), GraphQL 0 → 3.25 / 4
    expect(r.breakdown.skills).toBe(81);
    expect(r.missingSkills).toEqual([]);
    expect(r.relatedSkills).toEqual([{ skill: 'Next.js', via: 'React' }]);
    expect(r.missingPreferred).toEqual(['GraphQL']);
  });

  it('lowers the score for each missing year of experience', () => {
    const base = { skills: ['React', 'TypeScript', 'CSS'], designation: 'Frontend Engineer' };
    expect(scoreMatch(memberContext({ ...base, yearsOfExperience: 2 }), job).breakdown.experience).toBe(75);
    expect(scoreMatch(memberContext({ ...base, yearsOfExperience: 0 }), job).breakdown.experience).toBe(25);
    expect(scoreMatch(memberContext({ ...base, yearsOfExperience: 12 }), job).breakdown.experience).toBe(80);
  });

  it('scores roles by family, ignoring seniority', () => {
    const r = (designation, title) => scoreMatch(memberContext({ skills: [], designation }), { title, required: [], preferred: [], minYears: null, maxYears: null }).breakdown.role;
    expect(r('SDE 2', 'Senior Software Engineer')).toBe(100);
    expect(r('Backend Developer', 'Backend Engineer')).toBe(100);
    expect(r('Full Stack Developer', 'Frontend Engineer')).toBeGreaterThanOrEqual(70);
    expect(r('Data Analyst', 'Backend Engineer')).toBeLessThan(30);
  });

  it('leaves out parts with no data instead of guessing', () => {
    const r = scoreMatch(memberContext({ skills: ['Python'], designation: '' }), { title: 'Python Developer', required: ['Python'], preferred: [], minYears: null, maxYears: null });
    expect(r.breakdown).toEqual({ skills: 100, role: null, experience: null, location: null });
    expect(r.score).toBe(100);
  });

  it('asks for skills when the profile has none', () => {
    const r = scoreMatch(memberContext({ skills: [], designation: 'Engineer', yearsOfExperience: 2 }), job);
    expect(r.profileTip).toMatch(/Add your skills/);
  });
});

describe('stored jobs', () => {
  it('reads new and older job rows', () => {
    expect(jobRequirements({ title: 'T', skillsRequired: ['reactjs'], tags: ['ReactJS', 'graphql'], experienceRange: '2-4 years' })).toEqual({
      title: 'T', required: ['React'], preferred: ['GraphQL'], minYears: 2, maxYears: 4, location: null, workType: null,
    });
    // Older rows stored a JSON string; jobs with no stored skills are read from the description.
    expect(jobRequirements({ title: 'Go Developer', skillsRequired: '[]', tags: null, jobDescription: 'Golang and Kafka. 3+ years of experience.', minExperience: null }))
      .toMatchObject({ required: ['Go', 'Kafka'], minYears: 3 });
  });

  it('builds the feed card without any AI text', () => {
    const member = memberContext({ skills: ['React'], designation: 'Frontend Engineer', yearsOfExperience: 1 });
    const { matchScore, matchInsight } = feedMatch(member, { title: 'Frontend Engineer', skillsRequired: ['React', 'AWS'], tags: ['React', 'AWS'], experienceRange: '2-4 years', referralType: 'DIRECT_VOUCHER' });
    expect(matchScore).toBeGreaterThan(0);
    expect(matchInsight).not.toHaveProperty('summary');
    expect(matchInsight).toMatchObject({ strongSkills: ['React'], missingSkills: ['AWS'], experienceMet: false, requiredYears: { min: 2, max: 4 } });
    expect(matchInsight.experienceGap).toMatch(/asks for 2-4 years; you have 1 year/);
  });
});

describe('role without a useful designation', () => {
  it('falls back to the skills for "Student" or no designation', () => {
    expect(memberContext({ skills: ['React', 'TypeScript', 'CSS'], designation: 'Student' }).role).toMatchObject({ family: 'frontend', inferred: true });
    // Git is a tool everyone lists; it doesn't make someone DevOps.
    expect(memberContext({ skills: ['Java', 'Node.js', 'Docker', 'Git', 'HTML', 'CSS', 'Spring Boot'], designation: null }).role.family).toBe('backend');
  });
});

describe('alternatives and missing profile data', () => {
  it('treats "A or B" as A required, B nice-to-have', () => {
    expect(extractJobSkills('Engineer', 'Strong experience with Angular or React and PostgreSQL')).toEqual({
      required: ['Angular', 'PostgreSQL'], preferred: ['React'],
    });
  });

  it('gives no score (not 0%) when the profile has no skills', () => {
    const r = scoreMatch(memberContext({ skills: [], designation: 'Student' }), { title: 'Frontend Intern', required: ['React'], preferred: [], minYears: 0, maxYears: 0 });
    expect(r.score).toBeNull();
    expect(r.label).toBe('Not enough data');
    expect(r.missingSkills).toEqual(['React']);
  });
});

describe('skill index (feed fetches only jobs sharing a skill)', () => {
  it('stores lower-case keys for every job skill', () => {
    expect(jobSkillFields({ required: ['React', 'Node.js'], preferred: ['Docker'], minYears: 2 })).toEqual({
      skillsRequired: ['React', 'Node.js'], tags: ['React', 'Node.js', 'Docker'], minExperience: 2, skillKeys: ['react', 'node.js', 'docker'],
    });
  });

  it('searches with own, implied, substitute and built-on skills', () => {
    const keys = searchKeys(memberContext({ skills: ['React'] }));
    expect(keys).toEqual(expect.arrayContaining(['react', 'javascript', 'vue.js', 'angular', 'next.js', 'redux']));
    expect(keys).not.toContain('python');
  });

  it('never hides a job the scorer would give any skill credit for', () => {
    const names = [...SKILLS.keys()];
    for (const mine of names) {
      const member = memberContext({ skills: [mine] });
      const keys = new Set(searchKeys(member));
      for (const wanted of names) {
        const r = scoreMatch(member, { title: '', required: [wanted], preferred: [], minYears: null, maxYears: null });
        const credited = r.matchedSkills.length + r.relatedSkills.length > 0;
        if (credited && !keys.has(wanted.toLowerCase())) expect.fail(`${mine} gets credit for ${wanted} but the search would miss it`);
      }
    }
  });
});

describe('section headings (bullets never switch required/nice-to-have)', () => {
  it('keeps a short "... is preferred" bullet from making the rest optional', () => {
    expect(extractJobSkills('Backend Engineer', 'Requirements:\n- Experience with Kafka is preferred\n- Java\n- Spring Boot\n- PostgreSQL')).toEqual({
      required: ['Java', 'Spring Boot', 'PostgreSQL'], preferred: ['Kafka'],
    });
  });

  it('keeps a "... skills" bullet from ending a nice-to-have list', () => {
    expect(extractJobSkills('Engineer', 'Nice to have:\n- Kafka\n- Good communication skills\n- Docker')).toEqual({ required: [], preferred: ['Kafka', 'Docker'] });
  });

  it('reads markdown, bold, numbered and "Label: skills" headings', () => {
    expect(extractJobSkills('', '## Requirements\n* Java\n## Preferred Qualifications\n* Kafka')).toEqual({ required: ['Java'], preferred: ['Kafka'] });
    expect(extractJobSkills('', '**Must have:**\n- React\n**Good to have:**\n- GraphQL')).toEqual({ required: ['React'], preferred: ['GraphQL'] });
    expect(extractJobSkills('', 'Nice to have: Kafka, Docker\nRequirements: Golang, gRPC')).toEqual({ required: ['Go', 'gRPC'], preferred: ['Kafka', 'Docker'] });
    expect(extractJobSkills('', 'Qualifications:\n1. Strong in C++\nDesired skills:\n1. Python')).toEqual({ required: ['C++'], preferred: ['Python'] });
  });
});

describe('experience the poster typed (free text)', () => {
  it('reads years, ranges and months', () => {
    expect(parseYearsRange('3 to 5 yrs')).toEqual({ min: 3, max: 5 });
    expect(parseYearsRange('4–6 years')).toEqual({ min: 4, max: 6 });
    expect(parseYearsRange('5+')).toEqual({ min: 5, max: null });
    expect(parseYearsRange('5')).toEqual({ min: 5, max: null });
    expect(parseYearsRange('Minimum 3')).toEqual({ min: 3, max: null });
    expect(parseYearsRange('6-12 months')).toEqual({ min: 0, max: 1 });
  });

  it('ignores numbers that are not years', () => {
    for (const text of ['2024 batch', '2025 passouts', 'Senior (L5)', 'SDE 2', 'Any', 'Experienced']) expect(parseYearsRange(text), text).toBeNull();
    expect(parseYearsRange('SDE-2, 2-4 years')).toEqual({ min: 2, max: 4 });
  });
});

describe('experience that belongs to the company', () => {
  it('skips the company history in a job description', () => {
    expect(extractRequiredYears('We have 25 years of experience in fintech. You need 2+ years experience.')).toEqual({ min: 2, max: null });
    expect(extractRequiredYears('Founded in 1999, our company has over 20 years of experience. 3+ years experience in React required.')).toEqual({ min: 3, max: null });
    expect(extractRequiredYears('We are looking for a developer with 3+ years of experience in Node.js.')).toEqual({ min: 3, max: null });
    expect(extractRequiredYears('Join a team with 4+ years of experience building APIs.')).toEqual({ min: 4, max: null });
  });

  it('skips it in a resume too', () => {
    expect(statedYears('Looking to join a company with 20 years of experience. I have 2 years of experience.')).toBe(2);
  });
});

describe('resume dates', () => {
  const now = new Date('2026-11-30');
  it('reads two-digit years and month-year joined by a hyphen', () => {
    expect(yearsFromDateRanges("Experience\nAcme  Jan '20 - Mar '24", now)).toBe(4);
    expect(yearsFromDateRanges('Experience\nAcme  Jan-2020 - Mar-2023', now)).toBe(3);
    expect(yearsFromDateRanges("Experience\nAcme  '98 - '02", now)).toBe(4);
  });
});

describe('jobs that name no skills', () => {
  const member = memberContext({ skills: ['React', 'Node.js'], designation: 'Software Engineer', yearsOfExperience: 3 });

  it('get no score instead of one from the title alone', () => {
    for (const title of ['Multiple openings at Google', 'SDE-2']) {
      const { matchScore, matchInsight } = feedMatch(member, { title, jobDescription: 'Apply via the portal.', referralType: 'INFORMATION_LEAD' });
      expect(matchScore, title).toBeNull();
      expect(matchInsight).toMatchObject({ label: 'No skills listed', noScoreReason: 'job', profileTip: null });
    }
  });

  it('say why there is no score', () => {
    expect(scoreMatch(memberContext({ skills: [] }), { title: 'x', required: ['React'], preferred: [], minYears: null, maxYears: null }).noScoreReason).toBe('profile');
    expect(scoreMatch(member, { title: 'x', required: ['React'], preferred: [], minYears: null, maxYears: null }).noScoreReason).toBeNull();
  });
});

describe('hostile input (pasted text must never stall the server)', () => {
  it('reads 50,000-character runs of spaces, dashes and digits quickly', () => {
    const inputs = ['5' + ' '.repeat(50000) + 'years', '5' + '\t'.repeat(50000) + '-', 'Experience\njan ' + '- '.repeat(25000), '1 2 3 '.repeat(8000)];
    const start = performance.now();
    for (const text of inputs) {
      parseYearsRange(text);
      extractRequiredYears(text);
      extractResumeProfile(text);
      extractJobSkills('x', text);
    }
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('location', () => {
  const job = { title: 'Backend Engineer', required: ['Java'], preferred: [], minYears: null, maxYears: null };
  it('scores remote jobs and same-city jobs fully, other cities not at all', () => {
    const hyd = memberContext({ skills: ['Java'], location: 'Hyderabad, Telangana' });
    expect(scoreMatch(hyd, { ...job, location: 'Pune', workType: 'REMOTE' }).breakdown.location).toBe(100);
    expect(scoreMatch(hyd, { ...job, location: 'Hyderabad / Pune', workType: 'ONSITE' }).breakdown.location).toBe(100);
    expect(scoreMatch(hyd, { ...job, location: 'Chennai', workType: 'ONSITE' }).breakdown.location).toBe(0);
  });
  it('treats old city names as the same city and leaves unknowns out', () => {
    expect(scoreLocation('Bangalore, India', 'HYBRID', 'bengaluru')).toBe(1);
    expect(scoreLocation('', 'ONSITE', 'pune')).toBeNull();
    expect(scoreLocation('Pune', 'ONSITE', null)).toBeNull();
    expect(scoreMatch(memberContext({ skills: ['Java'] }), { ...job, location: 'Pune', workType: 'ONSITE' }).breakdown.location).toBeNull();
  });
});
