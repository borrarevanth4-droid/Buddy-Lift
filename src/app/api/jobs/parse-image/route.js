import { requireUser } from '@/lib/auth';
import { aiEnabled } from '@/lib/ai';
import { aiJobPosting } from '@/lib/aiExtract';
import { recordEvent } from '@/lib/events';
import { badRequest, errorJson, handle, json, parseForm } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';

export const maxDuration = 60; // the AI reading

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

/** The file's real type from its first bytes (the browser's type can't be trusted). */
function sniffImage(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

/**
 * Post a Job, photo autofill: the AI reads a photo or poster of a job posting (form field `image`)
 * and returns the form's fields. The photo is not stored. When AI is off this answers 503
 * AI_UNAVAILABLE and the page falls back to reading the photo with OCR in the browser.
 */
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  await rateLimit(`parse-jd:${user.id}`, 30, 60 * 60);
  if (!aiEnabled()) return errorJson(503, 'Photo reading is not available right now.', 'AI_UNAVAILABLE');

  const form = await parseForm(request);
  const file = form.get('image');
  if (!file || typeof file === 'string') throw badRequest('Please choose a photo.', 'MISSING_FILE');
  if (file.size > MAX_BYTES) throw badRequest('The photo must be 10 MB or smaller.', 'FILE_TOO_LARGE');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImage(bytes);
  if (!mimeType || !TYPES.has(mimeType)) throw badRequest('Please choose a photo (JPG, PNG or WebP).', 'INVALID_FILE');

  const out = await aiJobPosting({ image: { bytes, mimeType } });
  if (!out) return errorJson(503, "We couldn't read this photo.", 'AI_UNAVAILABLE');
  await recordEvent('JOB_EXTRACTED', { user, source: 'ai', years: null, location: out.location });
  return json(out);
});
