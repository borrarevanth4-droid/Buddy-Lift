/**
 * Shared HTTP helpers for the API routes.
 *
 * Error bodies carry both `message` (what the pages display) and `error`/`code` (the original v2
 * fields), so every page shows the real reason instead of a generic "failed".
 */
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';

export function json(data, status = 200) {
  return Response.json(data, { status });
}

export function errorJson(status, message, code = 'ERROR', extra = {}) {
  return Response.json({ success: false, error: message, message, code, ...extra }, { status });
}

/** Thrown from helpers (auth, lookups, validation) and turned into an error response by `handle`. */
export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const unauthorized = () => new HttpError(401, 'Please log in to continue.', 'MISSING_TOKEN');
export const forbidden = (message = 'You do not have access to this.', code = 'FORBIDDEN') => new HttpError(403, message, code);
export const notFound = (message = 'Not found.', code = 'NOT_FOUND') => new HttpError(404, message, code);
export const badRequest = (message, code = 'BAD_REQUEST') => new HttpError(400, message, code);

/** Wraps a route handler: HttpError → its response, anything else → logged 500 without internals. */
export function handle(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      // Next.js signals some control flow by throwing; those must reach Next.js.
      unstable_rethrow(err);
      if (err instanceof HttpError) return errorJson(err.status, err.message, err.code, err.extra);
      console.error('[api] unhandled error:', err instanceof Error ? err.stack || err.message : err);
      // Loaded here, not at the top: lib/http is imported everywhere and must stay light.
      await import('@/lib/systemLog').then((m) => m.recordError(args[0], err)).catch(() => {});
      return errorJson(500, 'Something went wrong. Please try again.', 'INTERNAL_ERROR');
    }
  };
}

function validationError(error) {
  const errors = {};
  for (const issue of error.issues) {
    const field = issue.path.join('.') || 'body';
    if (!(field in errors)) errors[field] = issue.message;
  }
  const first = Object.values(errors)[0] || 'Invalid request.';
  return new HttpError(400, first, 'VALIDATION_ERROR', { errors });
}

/** Parses a JSON body against a zod schema; throws a 400 naming the first invalid field. */
export async function parseJson(request, schema) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw badRequest('Request body must be valid JSON.', 'INVALID_JSON');
  }
  return parseValue(body, schema);
}

export function parseValue(value, schema) {
  const result = schema.safeParse(value);
  if (!result.success) throw validationError(result.error);
  return result.data;
}

/** Reads a multipart body; a 400 instead of a 500 when the body isn't form data. */
export async function parseForm(request) {
  try {
    return await request.formData();
  } catch {
    throw badRequest('Request must be multipart/form-data.', 'INVALID_FORM');
  }
}

/** String fields of a FormData as a plain object (files are skipped). */
export function formFields(form) {
  const out = {};
  for (const [key, value] of form.entries()) if (typeof value === 'string') out[key] = value;
  return out;
}

const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

/** Route `[id]` params are ids; anything else can't match a row, so it's a 404. */
export function parseId(id, message = 'Not found.') {
  if (!idSchema.safeParse(id).success) throw notFound(message);
  return id;
}

/** Best-effort client IP for rate limiting (Vercel sets x-forwarded-for). */
export function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

/** Page/limit query params with sane bounds (v2 accepted any limit). */
export function pagination(url, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const requested = Number.parseInt(url.searchParams.get('limit') || String(defaultLimit), 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, requested));
  return { page, limit, skip: (page - 1) * limit };
}
