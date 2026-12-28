/**
 * An abort signal that fires after `ms`. AbortSignal.timeout() is missing on older iPhones
 * (Safari before 16), where calling it throws and the request never starts, so this falls back
 * to an AbortController with a timer. Client-safe.
 */
export function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}
