/**
 * Tidies the text read from a job-posting photo (Tesseract OCR in the browser) before it goes into
 * the description. Designed posters have columns and icons:
 *  - OCR reads straight across two columns, mixing their sentences. With word positions we split
 *    each line at the gap between columns and give the left column first, then the right one.
 *  - Icons come out as stray symbols ("©", "®", "£3", "«") and ₹ as ¥.
 * The poster is still asked to check the text: this makes it readable, not perfect.
 *
 * @param {{ text?: string, blocks?: Array<{ paragraphs?: Array<{ lines?: Array<{ words?: Array<OcrWord> }> }> }> | null }} data
 *   Tesseract's result (`data`), with `blocks` when recognize() was asked for them.
 * @returns {{ text: string, removed: number }} cleaned text, and how many scraps were dropped
 *
 * @typedef {{ text: string, confidence?: number, bbox?: { x0: number, y0: number, x1: number, y1: number } }} OcrWord
 */
export function cleanOcrText(data) {
  const raw = String(data?.text || '');
  const blocks = readBlocks(data, raw);
  let removed = 0;

  const out = [];
  for (const lines of blocks) {
    for (const words of orderColumns(lines)) {
      if (!words) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
      const kept = [];
      for (const w of words) {
        // An icon read as a symbol plus a character or two ("£3", "®)"): not a word.
        if (/[©®™£§¶¢«»]/.test(w.text) && w.text.replace(/[^\p{L}\p{N}]/gu, '').length <= 2) { removed += 1; continue; }
        const t = fixSymbols(w.text);
        if (!t) continue;
        if (isJunkWord(t, w.confidence ?? 100)) { removed += 1; continue; }
        kept.push(t);
      }
      const line = kept.join(' ').replace(/\s+([,.;:!?)])/g, '$1').trim();
      if (!line) continue;
      if (isJunkLine(line)) { removed += 1; continue; }
      out.push(line);
    }
    if (out.length && out[out.length - 1] !== '') out.push('');
  }
  const text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // If cleaning left almost nothing, the photo was unusual: keep what OCR read.
  if (text.length < 20 && raw.trim().length >= 20) return { text: raw.trim(), removed: 0 };
  return { text, removed };
}

// Blocks of lines, each line a list of words. From the word-level result when present.
function readBlocks(data, raw) {
  if (Array.isArray(data?.blocks) && data.blocks.length) {
    return data.blocks.map((block) => (block?.paragraphs || []).flatMap((p) => (p?.lines || [])
      .map((l) => (l?.words || []).map((w) => ({ text: String(w?.text || ''), confidence: Number(w?.confidence ?? 100), bbox: w?.bbox })))
      .filter((ws) => ws.length)));
  }
  // Plain text only: no positions, so no column handling.
  const blocks = [[]];
  for (const l of raw.split(/\r?\n/).map((x) => x.trim())) {
    if (!l) { if (blocks[blocks.length - 1].length) blocks.push([]); continue; }
    blocks[blocks.length - 1].push(l.split(/\s+/).map((t) => ({ text: t })));
  }
  return blocks;
}

/**
 * Lines of one block, re-ordered so that two columns read one after the other. A line is cut where
 * the space between two words is much wider than a normal word gap. If several lines are cut at
 * about the same place, that's a column edge: each run of lines on either side of it is given as
 * its left parts, a blank line, then its right parts. Lines that span the edge end the run.
 * Returns lines (arrays of words), with null for a blank line.
 */
function orderColumns(lines) {
  const hasBoxes = lines.length > 0 && lines.every((ws) => ws.every((w) => w.bbox && Number.isFinite(w.bbox.x0)));
  if (!hasBoxes) return lines;

  const segmented = lines.map((ws) => {
    const sorted = [...ws].sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const heights = sorted.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
    const h = heights[Math.floor(heights.length / 2)] || 20;
    const segs = [[sorted[0]]];
    for (let i = 1; i < sorted.length; i += 1) {
      const gap = sorted[i].bbox.x0 - sorted[i - 1].bbox.x1;
      if (gap > Math.max(1.8 * h, 30)) segs.push([sorted[i]]); else segs[segs.length - 1].push(sorted[i]);
    }
    return segs.map((s) => ({ words: s, x0: s[0].bbox.x0, x1: s[s.length - 1].bbox.x1 }));
  });

  // The column edge: where the last part of cut lines usually starts.
  const starts = segmented.filter((s) => s.length >= 2).map((s) => s[s.length - 1].x0).sort((a, b) => a - b);
  if (starts.length < 2) return lines;
  const edge = starts[Math.floor(starts.length / 2)];
  const tol = 25;
  const side = (seg) => (seg.x0 >= edge - tol ? 'right' : seg.x1 <= edge - tol / 2 ? 'left' : 'span');

  const result = [];
  let left = [];
  let right = [];
  const flush = () => {
    result.push(...left);
    if (left.length && right.length) result.push(null);
    result.push(...right);
    left = []; right = [];
  };
  for (const segs of segmented) {
    const sides = segs.map(side);
    if (sides.includes('span')) { flush(); result.push(segs.flatMap((s) => s.words)); continue; }
    const l = segs.filter((_, i) => sides[i] === 'left').flatMap((s) => s.words);
    const r = segs.filter((_, i) => sides[i] === 'right').flatMap((s) => s.words);
    if (!right.length && !r.length) { result.push(...left, l); left = []; continue; } // no column yet
    if (l.length) left.push(l);
    if (r.length) right.push(r);
  }
  flush();
  return result;
}

const KEEP_SYMBOLS = /^(?:[-–—&/+%•·:|]|₹|\$)$/;

function fixSymbols(t) {
  return t
    .replace(/¥(?=\s?\d)/g, '₹') // ₹ is often read as ¥
    .replace(/^[|[\]{}"'“”‘’`~^*_=<>«»©®™£§¶°¢€@#]+(?=[\p{L}\p{N}])/u, '') // icon bits stuck to the front
    .replace(/([\p{L}\p{N}.,)])[|[\]{}"'“”‘’`~^*_=<>«»©®™£§¶°¢]+$/u, '$1') // …and to the end (no look-behind: older iPhones can't parse it)
    .trim();
}

function isJunkWord(t, confidence) {
  if (KEEP_SYMBOLS.test(t)) return false;
  const letters = (t.match(/[\p{L}\p{N}]/gu) || []).length;
  if (letters === 0) return true; // ©, ®, ¥, "@-
  // Short, unsure scraps ("Ei", "ie", "=e") next to icons. Longer words are kept even when OCR is
  // unsure: it often is about correct text (a salary like "35-40 LPA" can score 0).
  if (confidence < 65 && letters <= 2 && !/^(?:\d+|[A-Z]{2})$/.test(t)
    && !/^(?:a|I|to|in|of|on|at|or|an|as|is|be|by|we|us|it|up|no|do|go|if|my|so)$/i.test(t)) return true;
  return false;
}

function isJunkLine(line) {
  const letters = (line.match(/\p{L}/gu) || []).length;
  const nonSpace = line.replace(/\s/g, '').length;
  return letters < 2 || letters / nonSpace < 0.45;
}
