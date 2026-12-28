import { describe, expect, it } from 'vitest';
import { extractResumeDetails, findLinkedin, findPhone } from '@/lib/resumeDetails';

// Text as unpdf gives it: one line per PDF text line.
const classic = `PRIYA SHARMA
Senior Software Engineer
priya.sharma@example.com | +91 98765 43210 | Bengaluru, Karnataka
linkedin.com/in/priya-sharma-dev
SUMMARY
Backend engineer with 6 years of experience building payment systems.
EXPERIENCE
Senior Software Engineer | Razorpay Software Pvt Ltd Jan 2022 – Present
- Built the settlement engine in Go and PostgreSQL
Software Engineer | Infosys Limited Jul 2018 – Dec 2021
- Java microservices
EDUCATION
B.Tech, JNTU Hyderabad 2014 – 2018`;

const stacked = `Ravi Kumar Reddy
ravi.k@example.com
Mobile: 9123456780
Hyderabad
Professional Experience
Amazon Development Centre
SDE II
Mar 2021 - Present
• Owned the order pipeline
Education
Osmania University`;

const atStyle = `John Doe
Hyderabad, India · john@example.com · (+1) 415-555-0134
WORK EXPERIENCE
Product Manager at Freshworks, Chennai (2020 - Present)
Associate Product Manager at Zoho Corporation (2018 - 2020)`;

const summaryOnly = `Anita Desai
Pune
anita@example.com
Profile
Currently working at TCS as a Data Analyst with 3 years of experience.
Skills
Python, SQL`;

describe('resume details for onboarding', () => {
  it('reads a classic one-column resume', () => {
    expect(extractResumeDetails(classic)).toEqual({
      fullName: 'Priya Sharma',
      phoneNumber: '+91 98765 43210',
      linkedinUrl: 'https://www.linkedin.com/in/priya-sharma-dev',
      location: 'Bengaluru',
      designation: 'Senior Software Engineer',
      currentCompany: 'Razorpay Software Pvt Ltd',
    });
  });

  it('reads company and role on lines of their own', () => {
    expect(extractResumeDetails(stacked)).toMatchObject({
      fullName: 'Ravi Kumar Reddy',
      phoneNumber: '9123456780',
      location: 'Hyderabad',
      designation: 'SDE II',
      currentCompany: 'Amazon Development Centre',
    });
  });

  it('reads "Role at Company, City" and drops the city', () => {
    expect(extractResumeDetails(atStyle)).toMatchObject({
      fullName: 'John Doe',
      phoneNumber: '(+1) 415-555-0134',
      location: 'Hyderabad',
      designation: 'Product Manager',
      currentCompany: 'Freshworks',
    });
  });

  it('falls back to "currently working at X as Y"', () => {
    expect(extractResumeDetails(summaryOnly)).toMatchObject({
      fullName: 'Anita Desai',
      location: 'Pune',
      designation: 'Data Analyst',
      currentCompany: 'TCS',
    });
  });

  it('prefers the clickable LinkedIn link in the PDF', () => {
    expect(findLinkedin('LinkedIn', ['mailto:a@b.com', 'https://in.linkedin.com/in/ravi_k/'])).toBe('https://www.linkedin.com/in/ravi_k');
  });

  it('does not take years or date ranges for a phone number', () => {
    expect(findPhone('Jan 2019 - Dec 2023\n2014 - 2018')).toBe('');
    expect(findPhone('Order id 1234567890123')).toBe('');
  });

  it('returns blanks, not guesses, for an empty or scanned resume', () => {
    expect(extractResumeDetails('')).toEqual({ fullName: '', phoneNumber: '', linkedinUrl: '', location: '', designation: '', currentCompany: '' });
  });
});
