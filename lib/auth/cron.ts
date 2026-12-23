import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { getCronEnv } from "@/lib/config/env";
import { ServiceUnavailableError, UnauthorizedError } from "@/lib/errors/app-error";

/**
 * For scheduled-job routes: the request must carry
 * `Authorization: Bearer <CRON_SECRET>`, which Vercel sends automatically
 * when CRON_SECRET is set. Throws UnauthorizedError (401) otherwise, and
 * ServiceUnavailableError (503) if CRON_SECRET itself isn't configured, so
 * the route never runs unprotected.
 */
export function assertCronRequest(request: Request): void {
  // Read first: reading request data is what stops Next.js from prerendering
  // the route at build time, before any configuration check can answer.
  const header = request.headers.get("authorization") ?? "";

  let secret: string;
  try {
    secret = getCronEnv().CRON_SECRET;
  } catch (error) {
    // The message names the variable, never its value.
    console.error(error instanceof Error ? error.message : error);
    throw new ServiceUnavailableError("Scheduled jobs are not configured.");
  }

  if (!constantTimeEqual(header, `Bearer ${secret}`)) {
    throw new UnauthorizedError("Missing or invalid cron secret");
  }
}

/** Compares without revealing, through timing, how much of the value matched. */
function constantTimeEqual(actual: string, expected: string): boolean {
  // Hashing first gives equal-length inputs, which timingSafeEqual requires.
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(actual), digest(expected));
}
