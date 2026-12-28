/**
 * The one place the app talks to an AI model (Google Gemini, REST via fetch, no SDK).
 *
 * askJson() sends a prompt (and optionally one image) and returns the model's answer parsed as JSON,
 * or null when AI is off (no GEMINI_API_KEY), the call fails, times out or returns something that
 * isn't JSON. Callers always have a rule-based fallback, so a null answer never breaks a page.
 *
 * Never log prompts or answers: they hold resume and posting text.
 */

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 25_000;

export const aiEnabled = () => Boolean(process.env.GEMINI_API_KEY);
const model = () => process.env.GEMINI_MODEL || DEFAULT_MODEL;

/** Text of the first candidate in a generateContent answer. */
function answerText(body) {
  const parts = body?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p?.text || '').join('').trim();
}

/** The JSON object inside a model answer, also when it's wrapped in ```json fences. */
export function parseJsonAnswer(text) {
  if (!text) return null;
  const stripped = String(text).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const value = JSON.parse(stripped);
    return value && typeof value === 'object' ? value : null;
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(stripped.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

/**
 * prompt: instructions plus the text to read. image: { bytes: Uint8Array|Buffer, mimeType } (optional).
 * Returns a plain object, or null (see top of file).
 */
export async function askJson(prompt, { image = null, maxOutputTokens = 2048 } = {}) {
  if (!aiEnabled()) return null;
  const parts = [{ text: prompt }];
  if (image?.bytes?.length) {
    parts.push({ inline_data: { mime_type: image.mimeType, data: Buffer.from(image.bytes).toString('base64') } });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model())}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1, maxOutputTokens },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`[ai] Gemini answered ${res.status}`);
      return null;
    }
    return parseJsonAnswer(answerText(await res.json()));
  } catch (err) {
    console.error(`[ai] Gemini call failed: ${err?.name === 'AbortError' ? 'timeout' : 'network error'}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ─── Small helpers for cleaning what the model returns ─────────────────────────

export const str = (v, max = 255) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const strList = (v, max = 40) =>
  Array.isArray(v) ? [...new Set(v.map((x) => str(x, 60)).filter(Boolean))].slice(0, max) : [];
export function intOrNull(v, max = 60) {
  const n = typeof v === 'number' ? v : Number.parseFloat(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null;
}
