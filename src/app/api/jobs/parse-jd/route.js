import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { handle, json, parseJson } from '@/lib/http';
import { parsePostingText } from '@/lib/jobPosting';
import { rateLimit } from '@/lib/rate-limit';

// The Post a Job page sends { rawText }: the text it read from a photo of the posting (OCR in the
// browser). { jobDescription } is accepted too.
const schema = z
  .object({ rawText: z.string().optional(), jobDescription: z.string().optional() })
  .transform((b) => (b.rawText ?? b.jobDescription ?? '').trim())
  .pipe(z.string().min(1, 'Please provide the job posting text.').max(20000, 'The job posting text is too long.'));

/** Fills the Post a Job form from a posting's text. No AI: lib/jobPosting.js. */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`parse-jd:${user.id}`, 30, 60 * 60);
  const rawText = await parseJson(request, schema);
  return json(parsePostingText(rawText));
});
