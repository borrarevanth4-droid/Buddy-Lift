/**
 * Reads a scanned (image-only) resume PDF in the browser: each of the first pages is drawn onto a
 * canvas and read with Tesseract OCR, the same engine Post a Job uses for photos. Runs only when the
 * server found no text in the PDF. Returns the text ('' if nothing could be read).
 */
import { cleanOcrText } from '@/utils/ocrClean';

const MAX_PAGES = 2;

export async function readScannedPdf(file, onProgress = () => {}) {
  const [{ getDocumentProxy }, { createWorker }] = await Promise.all([import('unpdf'), import('tesseract.js')]);
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  const pages = Math.min(pdf.numPages, MAX_PAGES);
  let done = 0;
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress((done + m.progress) / pages);
    },
  });
  try {
    const texts = [];
    for (let i = 1; i <= pages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2 }); // ~150 dpi: sharp enough for OCR, still quick
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
      texts.push(cleanOcrText(data).text);
      done = i;
      onProgress(done / pages);
    }
    return texts.join('\n').trim();
  } finally {
    await worker.terminate();
  }
}
