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
  return (await parsePdf(bytes)).text;
}

/**
 * { text, links }: plain text of every page ('' for a scanned PDF) and the web links on the first
 * pages (a resume's "LinkedIn" is often only a clickable link, not written out).
 */
export async function parsePdf(bytes) {
  try {
    // unpdf may transfer the buffer to a worker, so parse a copy and keep the original for storage.
    const pdf = await getDocumentProxy(bytes.slice());
    const { text } = await extractText(pdf, { mergePages: true });
    const links = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      try {
        const annotations = await (await pdf.getPage(i)).getAnnotations();
        for (const a of annotations) if (typeof a.url === 'string' && /^https?:\/\//i.test(a.url)) links.push(a.url.slice(0, 500));
      } catch { /* links are a bonus; the text is what matters */ }
    }
    return { text: text || '', links: links.slice(0, 50) };
  } catch (err) {
    console.error('[pdf] parse failed:', err.message);
    throw badRequest('We could not read that PDF. Please upload a different file.', 'INVALID_PDF');
  }
}
