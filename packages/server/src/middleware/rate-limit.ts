import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

type RateLimitOptions = {
  /** Requests allowed per window. */
  limit: number;
  windowMs: number;
  /** Who is limited; return undefined to skip. */
  key: (c: Context) => string | undefined;
  /** Separates limiters that share keys. */
  name: string;
};

type Window = { start: number; count: number };

/**
 * Fixed-window rate limiting kept in memory. Fine for one server process;
 * with several instances behind a load balancer, move this to Redis.
 */
export function rateLimit({ limit, windowMs, key, name }: RateLimitOptions) {
  const windows = new Map<string, Window>();
  let lastSweep = Date.now();

  return createMiddleware(async (c, next) => {
    const id = key(c);
    if (!id) {
      return next();
    }
    const now = Date.now();

    // Drop finished windows now and then so the map cannot grow forever.
    if (now - lastSweep > windowMs) {
      for (const [k, w] of windows) {
        if (now - w.start >= windowMs) {
          windows.delete(k);
        }
      }
      lastSweep = now;
    }

    let window = windows.get(id);
    if (!window || now - window.start >= windowMs) {
      window = { start: now, count: 0 };
      windows.set(id, window);
    }
    window.count++;

    const remaining = Math.max(0, limit - window.count);
    const resetSeconds = Math.ceil((window.start + windowMs - now) / 1000);
    c.header("RateLimit-Limit", String(limit));
    c.header("RateLimit-Remaining", String(remaining));
    c.header("RateLimit-Reset", String(resetSeconds));

    if (window.count > limit) {
      c.header("Retry-After", String(resetSeconds));
      return c.json(
        {
          error: `Too many requests (${name}). Try again in ${resetSeconds}s.`,
        },
        429,
      );
    }
    return next();
  });
}
