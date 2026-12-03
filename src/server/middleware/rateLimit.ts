import type { Request, Response, NextFunction } from 'express';

export interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
  now?: () => number;
}

export interface RateLimiterStore {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  reset: () => void;
  stop: () => void;
}

/**
 * Per-IP sliding-window API rate limiter.
 * Expects `req.clientIp` to be already resolved safely (accounting for trusted proxies).
 */
export function createRateLimiter(options: RateLimitOptions): RateLimiterStore {
  const { maxRequests, windowMs } = options;
  const getNow = options.now ?? (() => Date.now());
  const buckets = new Map<string, number[]>();

  // Periodically prune stale IP buckets so memory stays bounded.
  const cleanupTimer = setInterval(() => {
    const cutoff = getNow() - windowMs;
    for (const [ip, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(ip);
      } else {
        buckets.set(ip, fresh);
      }
    }
  }, Math.max(10_000, windowMs));
  cleanupTimer.unref();

  const middleware = (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.clientIp || '0.0.0.0';
    const current = getNow();
    const cutoff = current - windowMs;

    const existing = buckets.get(ip) ?? [];
    const active = existing.filter((ts) => ts > cutoff);

    if (active.length >= maxRequests) {
      const oldestTs = active[0]!;
      const resetAtMs = oldestTs + windowMs;
      const retryAfterMs = Math.max(1000, resetAtMs - current);
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
      const retryAt = new Date(resetAtMs).toISOString();

      buckets.set(ip, active);

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAtMs / 1000)));
      res.setHeader('Retry-After', String(retryAfterSeconds));

      res.status(429).json({
        error: `Rate limit exceeded (${maxRequests} requests per minute). Retry in ${retryAfterSeconds}s.`,
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSeconds,
        retryAt,
      });
      return;
    }

    active.push(current);
    buckets.set(ip, active);

    const oldestTs = active[0]!;
    const resetEpochSec = Math.ceil((oldestTs + windowMs) / 1000);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - active.length)));
    res.setHeader('X-RateLimit-Reset', String(resetEpochSec));

    next();
  };

  return {
    middleware,
    reset: () => buckets.clear(),
    stop: () => clearInterval(cleanupTimer),
  };
}
