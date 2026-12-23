import "server-only";
import {
  enforceRateLimit,
  formatRetryAfter,
  type RateLimitPolicy,
} from "@/lib/rate-limit/enforce-rate-limit";
import type { RateLimitResult } from "@/lib/rate-limit/sliding-window";

export const LEAD_SUBMISSION_LIMIT = 5;
export const LEAD_SUBMISSION_WINDOW_MS = 60 * 60 * 1000;

const leadSubmissionPolicy: RateLimitPolicy = {
  prefix: "leaddesk:ratelimit:lead-submission",
  limit: LEAD_SUBMISSION_LIMIT,
  windowMs: LEAD_SUBMISSION_WINDOW_MS,
  limitedMessage: (retryAfterSeconds) =>
    `You've reached the limit of ${LEAD_SUBMISSION_LIMIT} enquiries per hour. Please try again in ${formatRetryAfter(retryAfterSeconds)}.`,
  unavailableMessage: "Enquiries can't be accepted right now. Please try again later.",
};

/** Enforces 5 enquiry attempts per client per rolling hour. Call exactly once per request. */
export function enforceLeadSubmissionRateLimit(clientKey: string): Promise<RateLimitResult> {
  return enforceRateLimit(leadSubmissionPolicy, clientKey);
}
