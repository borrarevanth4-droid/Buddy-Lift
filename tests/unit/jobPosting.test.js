import { describe, expect, it } from 'vitest';
import { findEmail, parsePostingText } from '@/lib/jobPosting';

describe('parsePostingText (photo autofill, no AI)', () => {
  it('reads labelled lines', () => {
    const r = parsePostingText([
      'Job Title: Senior Data Engineer',
      'Company: Swiggy',
      'Location: Bangalore / Remote',
      'Experience: 5+ years',
      'Salary: ₹30L - ₹45L per annum',
      'Must have: Python, Spark, Airflow',
      'Nice to have: Kafka',
    ].join('\n'));
    expect(r).toMatchObject({
      title: 'Senior Data Engineer', company: 'Swiggy', location: 'Bangalore / Remote',
      experienceRange: '5+ years', salaryRange: '₹30L - ₹45L per annum',
    });
    expect(r.skills).toContain('Python');
    expect(r.skills).toContain('Kafka');
    expect(r.skills.indexOf('Python')).toBeLessThan(r.skills.indexOf('Kafka')); // required before nice-to-have
  });

  it('reads a "We\'re hiring" layout with "Title at Company"', () => {
    const r = parsePostingText("We're hiring: Frontend Developer at Razorpay\nWork from Pune or Hyderabad\nWe need 2-4 years of experience with React and TypeScript.");
    expect(r).toMatchObject({ title: 'Frontend Developer', company: 'Razorpay', location: 'Pune, Hyderabad', experienceRange: '2-4 years' });
    expect(r.skills).toEqual(['React', 'TypeScript']);
  });

  it('finds the company from "X is hiring" or "About X"', () => {
    expect(parsePostingText('Acme Labs is hiring\nML Engineer\nPython, PyTorch').company).toBe('Acme Labs');
    expect(parsePostingText('ML Engineer\nAbout Acme Labs\nWe build robots.').company).toBe('Acme Labs');
    expect(parsePostingText('ML Engineer\nAbout the role\nYou will build models.').company).toBe('');
  });

  it('recognises fresher roles and salary in LPA without a label', () => {
    const r = parsePostingText('Graduate Engineer Trainee - Freshers welcome\nPackage 6-8 LPA\nJava and SQL');
    expect(r.salaryRange).toBe('6-8 LPA');
    expect(r.skills).toEqual(['Java', 'SQL']);
  });

  it('leaves fields empty rather than guessing', () => {
    expect(parsePostingText('Great opportunity, apply now!')).toEqual({
      title: '', company: '', location: '', experienceRange: '', salaryRange: '', contactEmail: '', skills: [],
    });
    expect(parsePostingText('')).toEqual({ title: '', company: '', location: '', experienceRange: '', salaryRange: '', contactEmail: '', skills: [] });
  });

  it('copes with messy OCR text', () => {
    const r = parsePostingText('  • Position :  DevOps Engineer  \n\n| Location | Chennai |\n Exp - 4 to 6 yrs \n Skills: AWS, Kubernetes, Terraform ');
    expect(r).toMatchObject({ title: 'DevOps Engineer', location: 'Chennai', experienceRange: '4-6 years' });
    expect(r.skills).toEqual(expect.arrayContaining(['AWS', 'Kubernetes', 'Terraform']));
  });

  it('reads a LinkedIn post screenshot', () => {
    const r = parsePostingText('Priya Sharma • 2nd\nTalent Acquisition at Flipkart\n3d • Edited\n#hiring We are hiring for SDE 2 - Backend!\nLocation: Bengaluru (Hybrid)\nExp: 3-6 yrs\nTech: Java, Spring Boot, AWS');
    expect(r).toEqual({
      title: 'SDE 2 - Backend', company: 'Flipkart', location: 'Bengaluru (Hybrid)', experienceRange: '3-6 years',
      salaryRange: '', contactEmail: '', skills: ['Java', 'Spring Boot', 'AWS'],
    });
  });

  it('reads a LinkedIn job page screenshot', () => {
    const r = parsePostingText('Software Engineer, Machine Learning\nGoogle · Hyderabad, Telangana, India · 1 week ago\nMinimum qualifications:\n2 years of experience with software development in Python.\nPreferred qualifications:\nExperience with TensorFlow or PyTorch.');
    expect(r).toMatchObject({ title: 'Software Engineer, Machine Learning', company: 'Google', location: 'Hyderabad', experienceRange: '2+ years' });
    expect(r.skills).toEqual(['Machine Learning', 'Python', 'TensorFlow', 'PyTorch']);
  });

  it('keeps a dash inside a title', () => {
    expect(parsePostingText('Company : Infosys\nRole : Associate Consultant - SAP')).toMatchObject({ title: 'Associate Consultant - SAP', company: 'Infosys' });
  });

  it('stays fast on hostile input', () => {
    const inputs = [' '.repeat(20000), '1'.repeat(20000), '₹1 '.repeat(6000), `${'a '.repeat(9000)}\n`.repeat(2), 'at '.repeat(7000),
      'x · '.repeat(5000), `${'hiring '.repeat(3000)} at x`, '#a'.repeat(9000), 'Location: '.repeat(2000),
      `${'talent acquisition '.repeat(1000)}at x`, `About ${'the '.repeat(5000)}`];
    for (const text of inputs) {
      const t = Date.now();
      parsePostingText(text);
      expect(Date.now() - t).toBeLessThan(1000);
    }
  });

  describe('chat-style messages (WhatsApp / Telegram screenshots)', () => {
    const MSG = 'Blusapphire, Hyderabad is looking for experienced  soc analyst L1. Salary would be 8-12 lpa. Please send resume if anyone looking for it';

    it('reads title, company, city and salary from one sentence', () => {
      expect(parsePostingText(`${MSG}\n2:29 pm`)).toMatchObject({
        title: 'SOC Analyst L1', company: 'Blusapphire', location: 'Hyderabad', salaryRange: '8-12 LPA',
      });
    });

    it('copes with OCR line wraps and "Ipa" misreads', () => {
      const wrapped = 'Blusapphire, Hyderabad is looking for experienced soc analyst L1. Salary would\nbe 8-12 Ipa. Please send resume if anyone looking for it\n2:29 pm ✓✓';
      expect(parsePostingText(wrapped)).toMatchObject({ title: 'SOC Analyst L1', company: 'Blusapphire', salaryRange: '8-12 LPA' });
    });

    it('handles other ways people ask', () => {
      expect(parsePostingText('Hi all, Zoho is hiring for java developer with 2+ years of experience in Chennai')).toMatchObject({
        title: 'Java Developer', company: 'Zoho', location: 'Chennai', experienceRange: '2+ years',
      });
      expect(parsePostingText('We have an opening for a QA engineer in our Pune office. CTC up to 10 LPA')).toMatchObject({
        title: 'QA Engineer', company: '', location: 'Pune',
      });
      expect(parsePostingText('Looking for a react developer at Swiggy, Bangalore')).toMatchObject({ title: 'React Developer', company: 'Swiggy' });
    });

    it("doesn't invent a title when the message names no role", () => {
      expect(parsePostingText('Anyone looking for a change? DM me').title).toBe('');
    });
  });
});

describe('contact email from a posting photo', () => {
  it('finds the email in the text', () => {
    expect(parsePostingText(['Hiring: Java Developer', 'Send your CV to HR.Team@Acme.co.in today'].join('\n')).contactEmail).toBe('hr.team@acme.co.in');
  });
  it('joins spaces OCR adds around @ and dots', () => {
    expect(findEmail('mail careers @ zoho . com')).toBe('careers@zoho.com');
  });
  it('is empty when there is none', () => {
    expect(parsePostingText('We are hiring a QA engineer in Pune').contactEmail).toBe('');
  });
  it('skips image file names', () => {
    expect(findEmail('logo@2x.png')).toBe('');
  });
});
