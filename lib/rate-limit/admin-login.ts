import "server-only";
import {
  enforceRateLimit,
  formatRetryAfter,
  type RateLimitPolicy,
} from "@/lib/rate-limit/enforce-rate-limit";
import type { RateLimitResult } from "@/lib/rate-limit/sliding-window";

export const ADMIN_LOGIN_LIMIT = 5;
export const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;

export const SIGN_IN_UNAVAILABLE_MESSAGE =
  "Sign-in is temporarily unavailable. Please try again later.";

const adminLoginPolicy: RateLimitPolicy = {
  prefix: "leaddesk:ratelimit:admin-login",
  limit: ADMIN_LOGIN_LIMIT,
  windowMs: ADMIN_LOGIN_WINDOW_MS,
  limitedMessage: (retryAfterSeconds) =>
    `Too many sign-in attempts. Please try again in ${formatRetryAfter(retryAfterSeconds)}.`,
  unavailableMessage: SIGN_IN_UNAVAILABLE_MESSAGE,
};

/**
 * Enforces 5 login attempts per client per rolling 15 minutes. Every attempt
 * counts, successful or not: deciding only after the password check would let
 * many parallel requests through before any of them were recorded.
 */
export function enforceAdminLoginRateLimit(clientKey: string): Promise<RateLimitResult> {
  return enforceRateLimit(adminLoginPolicy, clientKey);
}
