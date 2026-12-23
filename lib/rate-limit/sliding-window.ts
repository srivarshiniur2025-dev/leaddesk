import "server-only";
import { randomUUID } from "node:crypto";
import type { Redis } from "@upstash/redis";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Seconds until the oldest counted attempt leaves the window. 0 when allowed. */
  retryAfterSeconds: number;
}

interface SlidingWindowOptions {
  redis: Pick<Redis, "multi" | "zrem">;
  prefix: string;
  limit: number;
  windowMs: number;
  now?: () => number;
}

/**
 * Exact sliding-log rate limiter ("at most `limit` attempts in any rolling `windowMs`").
 *
 * Each identifier has a Redis sorted set whose members are attempts and whose
 * scores are their timestamps (ms). On every check, in one atomic transaction:
 *   1. remove attempts older than the window,
 *   2. add this attempt,
 *   3. count the attempts now in the window,
 *   4. read the oldest attempt (to compute Retry-After),
 *   5. let the key expire one window after the latest attempt.
 * If the count is over the limit, this attempt is removed again, so rejected
 * attempts never extend the block.
 */
export function createSlidingWindowLimiter({
  redis,
  prefix,
  limit,
  windowMs,
  now = Date.now,
}: SlidingWindowOptions) {
  return {
    async check(identifier: string): Promise<RateLimitResult> {
      const timestamp = now();
      const key = `${prefix}:${identifier}`;
      const attempt = `${timestamp}:${randomUUID()}`;

      const transaction = redis.multi();
      transaction.zremrangebyscore(key, 0, timestamp - windowMs);
      transaction.zadd(key, { score: timestamp, member: attempt });
      transaction.zcard(key);
      transaction.zrange(key, 0, 0, { withScores: true });
      transaction.pexpire(key, windowMs);

      const [, , count, oldest] = await transaction.exec<
        [number, number | null, number, (string | number)[], number]
      >();

      if (count <= limit) {
        return { allowed: true, limit, remaining: limit - count, retryAfterSeconds: 0 };
      }

      try {
        await redis.zrem(key, attempt);
      } catch {
        // The request is rejected either way. A leftover entry can only make
        // the limit stricter for this client, never looser.
      }

      const oldestTimestamp = Number(oldest[1] ?? timestamp);
      const retryAfterMs = oldestTimestamp + windowMs - timestamp;

      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      };
    },
  };
}
