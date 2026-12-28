import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { aiJobPosting, fillBlanks } from '@/lib/aiExtract';
import { recordEvent } from '@/lib/events';
import { handle, json, parseJson } from '@/lib/http';
import { parsePostingText } from '@/lib/jobPosting';
import { rateLimit } from '@/lib/rate-limit';

export const maxDuration = 60; // the AI reading

// The Post a Job page sends { rawText }: pasted posting text, or the text it read from a photo with
// OCR in the browser when AI is off. { jobDescription } is accepted too.
const schema = z
  .object({ rawText: z.string().optional(), jobDescription: z.string().optional() })
  .transform((b) => (b.rawText ?? b.jobDescription ?? '').trim())
  .pipe(z.string().min(1, 'Please provide the job posting text.').max(20000, 'The job posting text is too long.'));

/** Fills the Post a Job form from a posting's text: AI first, plain rules (lib/jobPosting.js) for anything it misses. */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`parse-jd:${user.id}`, 30, 60 * 60);
  const rawText = await parseJson(request, schema);
  const rules = parsePostingText(rawText);
  const ai = await aiJobPosting({ text: rawText });
  const out = ai ? fillBlanks(ai, rules) : { ...rules, source: 'rules' };
  await recordEvent('JOB_EXTRACTED', { user, source: out.source, years: null, location: out.location });
  return json(out);
});

