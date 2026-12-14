// Simple in-memory fixed-window rate limiter.
// Works per server instance. On serverless hosting (e.g. Vercel) swap the
// internals for Upstash Ratelimit without changing call sites.

type Entry = { count: number; resetAt: number };

export function createRateLimiter({
  limit,
  windowMs,
}: {
  limit: number;
  windowMs: number;
}) {
  const hits = new Map<string, Entry>();

  return {
    /** Records a hit for `key` and returns true when it is over the limit. */
    isLimited(key: string): boolean {
      const now = Date.now();

      // Occasionally drop expired entries so the map can't grow forever.
      if (hits.size > 10_000) {
        hits.forEach((entry, k) => {
          if (entry.resetAt < now) hits.delete(k);
        });
      }

      const entry = hits.get(key);
      if (!entry || entry.resetAt < now) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return false;
      }
      entry.count += 1;
      return entry.count > limit;
    },
  };
}

export function getClientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}
