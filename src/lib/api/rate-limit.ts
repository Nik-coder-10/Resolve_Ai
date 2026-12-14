import type { NextRequest } from 'next/server';
import { Errors } from './errors';

interface Bucket {
  count: number;
  resetAt: number;
}

// Simple in-process fixed-window limiter. A distributed deployment should
// replace this with Redis; it is intentionally dependency-free here.
// SERVERLESS NOTE (Vercel): state is per warm function instance and resets
// on cold start, so limits are approximate under scale-out. That is an
// accepted trade-off for this deployment; for strict enforcement move these
// buckets to a shared store (e.g. Upstash Redis). See docs/DEPLOYMENT.md.
const buckets = new Map<string, Bucket>();

export function rateLimit(opts: {
  key: string;
  limit: number;
  windowMs: number;
  req: NextRequest;
  /**
   * Prefer the authenticated user id over the IP for signed-in routes so one
   * shared connection cannot throttle every account behind it.
   */
  identifier?: string;
}) {
  const ip =
    opts.req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    opts.req.headers.get('x-real-ip') ||
    'unknown';
  const key = `${opts.key}:${opts.identifier ?? ip}`;
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return;
  }
  if (bucket.count >= opts.limit) {
    throw Errors.tooMany('Too many requests. Please try again shortly.');
  }
  bucket.count += 1;

  // Opportunistic cleanup
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k);
  }
}
