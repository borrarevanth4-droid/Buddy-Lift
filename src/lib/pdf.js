import { extractText, getDocumentProxy } from 'unpdf';
import { badRequest } from '@/lib/http';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** Reads an uploaded resume: required, ≤ 5 MB, and actually a PDF (checked by its bytes). */
export async function readResumeUpload(value) {
  if (!value || typeof value === 'string' || value.size === 0) throw badRequest('Resume file is required.', 'MISSING_FILE');
  if (value.size > MAX_RESUME_BYTES) throw badRequest('Resume must be 5 MB or smaller.', 'FILE_TOO_LARGE');
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    throw badRequest('Resume must be a PDF file.', 'NOT_A_PDF');
  }
  return bytes;
}

/** Plain text of every page; '' if the PDF has no extractable text. */
export async function parsePdfText(bytes) {
  try {
    // unpdf may transfer the buffer to a worker, so parse a copy and keep the original for storage.
    const pdf = await getDocumentProxy(bytes.slice());
    const { text } = await extractText(pdf, { mergePages: true });
    return text || '';
  } catch (err) {
    console.error('[pdf] parse failed:', err.message);
    throw badRequest('We could not read that PDF. Please upload a different file.', 'INVALID_PDF');
  }
}
