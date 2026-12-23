import "server-only";
import { Redis } from "@upstash/redis";
import { getRateLimitEnv } from "@/lib/config/env";

const REDIS_TIMEOUT_MS = 5_000;

/** Upstash Redis client for the rate limiter. Throws if Upstash isn't configured. */
export function createRedisClient(): Redis {
  const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getRateLimitEnv();

  return new Redis({
    url: UPSTASH_REDIS_REST_URL,
    token: UPSTASH_REDIS_REST_TOKEN,
    // The default (5 retries) can hold a request for several seconds during an outage.
    retry: { retries: 2 },
    signal: () => AbortSignal.timeout(REDIS_TIMEOUT_MS),
  });
}
