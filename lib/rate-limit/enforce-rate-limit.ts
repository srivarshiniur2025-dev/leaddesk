import "server-only";
import { RateLimitError, ServiceUnavailableError } from "@/lib/errors/app-error";
import { createRedisClient } from "@/lib/rate-limit/redis";
import {
  createSlidingWindowLimiter,
  type RateLimitResult,
} from "@/lib/rate-limit/sliding-window";

export interface RateLimitPolicy {
  /** Redis key prefix. Each policy counts attempts separately. */
  prefix: string;
  limit: number;
  windowMs: number;
  /** Shown to the client once the limit is reached. */
  limitedMessage: (retryAfterSeconds: number) => string;
  /** Shown to the client when the limiter can't run. Never includes the cause. */
  unavailableMessage: string;
}

/** "about 1 minute", "about 15 minutes": rounded up so the client never retries too early. */
export function formatRetryAfter(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `about ${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function createLimiter(policy: RateLimitPolicy) {
  return createSlidingWindowLimiter({
    redis: createRedisClient(),
    prefix: policy.prefix,
    limit: policy.limit,
    windowMs: policy.windowMs,
  });
}

/**
 * Records one attempt for `clientKey` under `policy` and throws a
 * RateLimitError (429) once the limit is exceeded. Call exactly once per request.
 *
 * Fails closed: if Redis is unreachable or not configured, the request is
 * rejected with a 503 instead of being let through unlimited.
 */
export async function enforceRateLimit(
  policy: RateLimitPolicy,
  clientKey: string,
): Promise<RateLimitResult> {
  let result: RateLimitResult;

  try {
    result = await createLimiter(policy).check(clientKey);
  } catch (error) {
    console.error(`Rate limiter "${policy.prefix}" unavailable; rejecting request.`, error);
    throw new ServiceUnavailableError(policy.unavailableMessage);
  }

  if (!result.allowed) {
    throw new RateLimitError(
      policy.limitedMessage(result.retryAfterSeconds),
      result.retryAfterSeconds,
    );
  }

  return result;
}
