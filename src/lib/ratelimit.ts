import { AuthError } from './auth';

/**
 * Small in-memory rate limiter for write actions (OWASP: protection against automated abuse).
 * Per server process. If you run several instances, use a shared store instead (e.g. a table).
 */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max = 60, windowMs = 60_000) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) throw new AuthError(403, 'Too many requests. Please wait a minute and try again.');
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1]! > windowMs) hits.delete(k);
}
