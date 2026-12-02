interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * Sliding-window in-memory rate limiter per key (IP / route).
 * Protects public complaint submission, OTP requests, and employee login from brute force & spam.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();

  check(key: string, maxRequests: number, windowMs: number): { allowed: boolean; remaining: number; resetInSeconds: number } {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: maxRequests - 1, resetInSeconds: Math.ceil(windowMs / 1000) };
    }

    if (existing.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetInSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: maxRequests - existing.count,
      resetInSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}
