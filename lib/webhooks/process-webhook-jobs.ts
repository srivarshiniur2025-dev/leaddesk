import "server-only";
import { randomUUID } from "node:crypto";
import type { Collection, Filter, ObjectId } from "mongodb";
import { getWebhookEnv, type WebhookEnv } from "@/lib/config/env";
import { getWebhookJobsCollection } from "@/lib/db/collections";
import { sendWebhook, WEBHOOK_TIMEOUT_MS } from "@/lib/webhooks/send-webhook";
import type { WebhookJobDocument } from "@/types/webhook";

/** Attempts per job, the first one included. */
export const MAX_WEBHOOK_ATTEMPTS = 8;
const FIRST_RETRY_DELAY_MS = 5 * 60 * 1000;
const MAX_RETRY_DELAY_MS = 6 * 60 * 60 * 1000;
/** How long a claim lasts. Longer than one delivery can take, so a live worker never loses its job. */
const CLAIM_DURATION_MS = WEBHOOK_TIMEOUT_MS * 6;
const DEFAULT_BATCH_SIZE = 25;
/** Stop claiming new jobs after this long, so a run finishes well within the function's time limit. */
const DEFAULT_TIME_BUDGET_MS = 45_000;
const ABANDONED_ATTEMPT_ERROR = "The last delivery attempt did not finish (the worker stopped or timed out)";

/**
 * Wait before the attempt after `attempts` failed ones: 5 min, 10, 20, 40,
 * 80, 160, then 320 min, doubling each time and never more than 6 hours.
 */
export function retryDelayMs(attempts: number): number {
  return Math.min(FIRST_RETRY_DELAY_MS * 2 ** (attempts - 1), MAX_RETRY_DELAY_MS);
}

export interface ProcessWebhookJobsResult {
  /** false when WEBHOOK_URL is missing or invalid; nothing was attempted. */
  configured: boolean;
  delivered: number;
  retrying: number;
  failed: number;
}

interface ProcessOptions {
  /** Only this job (used right after it was created). */
  jobId?: ObjectId;
  batchSize?: number;
  timeBudgetMs?: number;
  /** The current time; tests pass a later one to simulate waiting. */
  now?: () => Date;
}

/**
 * Delivers due webhook jobs one at a time. Safe to run in several places at
 * once (after a status change, from the schedule, twice by accident): each
 * job is claimed with one atomic update, so only one worker sends it.
 *
 * Delivery is at least once. If a worker stops after sending but before
 * recording the result, its claim expires and the job is sent again. The
 * payload's `eventId` lets the receiver ignore the repeat.
 */
export async function processDueWebhookJobs({
  jobId,
  batchSize = DEFAULT_BATCH_SIZE,
  timeBudgetMs = DEFAULT_TIME_BUDGET_MS,
  now = () => new Date(),
}: ProcessOptions = {}): Promise<ProcessWebhookJobsResult> {
  const result: ProcessWebhookJobsResult = { configured: true, delivered: 0, retrying: 0, failed: 0 };

  let config: WebhookEnv;
  try {
    config = getWebhookEnv();
  } catch (error) {
    // Jobs stay pending without using up attempts, and are sent once the URL is configured.
    console.error(
      "Webhook delivery skipped:",
      error instanceof Error ? error.message : error,
    );
    return { ...result, configured: false };
  }

  const jobs = await getWebhookJobsCollection();
  const startedAt = Date.now();
  result.failed += await failAbandonedJobs(jobs, now());

  for (let processed = 0; processed < batchSize; processed += 1) {
    if (Date.now() - startedAt > timeBudgetMs) break;

    const job = await claimNextJob(jobs, now(), jobId);
    if (!job) break;

    const outcome = await sendWebhook(config, job.payload);
    const recorded = await recordOutcome(jobs, job, outcome.ok ? null : outcome.error, now());
    if (recorded) result[recorded] += 1;
  }

  return result;
}

/**
 * Claims the oldest due job: pending and past its retry time, or processing
 * with a claim that has expired (its worker stopped). Counts the attempt.
 */
async function claimNextJob(
  jobs: Collection<WebhookJobDocument>,
  now: Date,
  jobId: ObjectId | undefined,
): Promise<WebhookJobDocument | null> {
  const filter: Filter<WebhookJobDocument> = {
    ...(jobId ? { _id: jobId } : {}),
    attempts: { $lt: MAX_WEBHOOK_ATTEMPTS },
    $or: [
      { status: "pending", nextAttemptAt: { $lte: now } },
      { status: "processing", lockedUntil: { $lte: now } },
    ],
  };

  return jobs.findOneAndUpdate(
    filter,
    {
      $set: {
        status: "processing",
        lockId: randomUUID(),
        lockedUntil: new Date(now.getTime() + CLAIM_DURATION_MS),
        lastAttemptAt: now,
        updatedAt: now,
      },
      $inc: { attempts: 1 },
    },
    { sort: { nextAttemptAt: 1, _id: 1 }, returnDocument: "after" },
  );
}

/**
 * Saves the result of an attempt. The update only applies while this worker
 * still holds the claim, so a slow worker can't overwrite a newer attempt.
 */
async function recordOutcome(
  jobs: Collection<WebhookJobDocument>,
  job: WebhookJobDocument,
  error: string | null,
  now: Date,
): Promise<"delivered" | "retrying" | "failed" | null> {
  const claim = { _id: job._id, status: "processing" as const, lockId: job.lockId };
  const released = { lockId: null, lockedUntil: null, updatedAt: now };

  if (error === null) {
    const update = await jobs.updateOne(claim, {
      $set: { ...released, status: "delivered", deliveredAt: now, nextAttemptAt: null, lastError: null },
    });
    return update.modifiedCount === 1 ? "delivered" : null;
  }

  console.error(`Webhook ${job.event} delivery failed (job ${job._id.toHexString()}, attempt ${job.attempts}): ${error}`);

  if (job.attempts >= MAX_WEBHOOK_ATTEMPTS) {
    const update = await jobs.updateOne(claim, {
      $set: { ...released, status: "failed", nextAttemptAt: null, lastError: error },
    });
    return update.modifiedCount === 1 ? "failed" : null;
  }

  const update = await jobs.updateOne(claim, {
    $set: {
      ...released,
      status: "pending",
      nextAttemptAt: new Date(now.getTime() + retryDelayMs(job.attempts)),
      lastError: error,
    },
  });
  return update.modifiedCount === 1 ? "retrying" : null;
}

/** Jobs whose final attempt never reported back can't be claimed again, so they fail here. */
async function failAbandonedJobs(jobs: Collection<WebhookJobDocument>, now: Date): Promise<number> {
  const update = await jobs.updateMany(
    { status: "processing", lockedUntil: { $lte: now }, attempts: { $gte: MAX_WEBHOOK_ATTEMPTS } },
    {
      $set: {
        status: "failed",
        lockId: null,
        lockedUntil: null,
        nextAttemptAt: null,
        lastError: ABANDONED_ATTEMPT_ERROR,
        updatedAt: now,
      },
    },
  );
  return update.modifiedCount;
}
