import "server-only";
import { ObjectId, type Filter } from "mongodb";
import { getWebhookJobsCollection } from "@/lib/db/collections";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { MAX_WEBHOOK_ATTEMPTS } from "@/lib/webhooks/process-webhook-jobs";
import {
  WEBHOOK_JOB_STATUSES,
  type WebhookJob,
  type WebhookJobCounts,
  type WebhookJobDocument,
  type WebhookJobStatus,
} from "@/types/webhook";

function toIso(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}

/** Copies fields one by one, so the internal claim fields never reach the API. */
export function toWebhookJob(document: WebhookJobDocument): WebhookJob {
  return {
    id: document._id.toHexString(),
    eventId: document.payload.eventId,
    event: document.event,
    leadId: document.leadId.toHexString(),
    status: document.status,
    attempts: document.attempts,
    maxAttempts: MAX_WEBHOOK_ATTEMPTS,
    nextAttemptAt: toIso(document.nextAttemptAt),
    lastAttemptAt: toIso(document.lastAttemptAt),
    lastError: document.lastError,
    deliveredAt: toIso(document.deliveredAt),
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    payload: document.payload,
  };
}

/**
 * The most recent webhook jobs, newest first, optionally only those with one
 * status or for one lead. `leadId` must already be validated.
 */
export async function listWebhookJobs({
  status,
  leadId,
  limit,
}: {
  status?: WebhookJobStatus;
  leadId?: string;
  limit: number;
}): Promise<WebhookJob[]> {
  const jobs = await getWebhookJobsCollection();
  const filter: Filter<WebhookJobDocument> = {
    ...(status ? { status } : {}),
    ...(leadId ? { leadId: new ObjectId(leadId) } : {}),
  };
  const documents = await jobs.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).toArray();
  return documents.map(toWebhookJob);
}

/** How many jobs are in each state, with zero for empty states. */
export async function countWebhookJobsByStatus(): Promise<WebhookJobCounts> {
  const jobs = await getWebhookJobsCollection();
  const groups = await jobs
    .aggregate<{ _id: WebhookJobStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }])
    .toArray();

  const counts = Object.fromEntries(WEBHOOK_JOB_STATUSES.map((status) => [status, 0])) as WebhookJobCounts;
  for (const { _id, count } of groups) {
    if (_id in counts) counts[_id] = count;
  }
  return counts;
}

/**
 * How long past its retry time a pending job may wait before it counts as
 * overdue: the 15-minute schedule, up to 15 minutes of scheduler delay on
 * the Hobby plan, and a margin.
 */
export const WEBHOOK_OVERDUE_AFTER_MS = 45 * 60 * 1000;

export interface WebhookActivity {
  lastDeliveredAt: Date | null;
  /** Most recent delivery that needed more than one attempt: evidence that retries work. */
  lastRetriedDeliveryAt: Date | null;
  overdueCount: number;
}

/** Delivery evidence from the outbox, for the Operations page. */
export async function getWebhookActivity(now: Date = new Date()): Promise<WebhookActivity> {
  const jobs = await getWebhookJobsCollection();
  const [lastDelivered, lastRetried, overdueCount] = await Promise.all([
    jobs.findOne({ status: "delivered" }, { sort: { deliveredAt: -1 }, projection: { deliveredAt: 1 } }),
    jobs.findOne(
      { status: "delivered", attempts: { $gt: 1 } },
      { sort: { deliveredAt: -1 }, projection: { deliveredAt: 1 } },
    ),
    jobs.countDocuments({
      status: "pending",
      nextAttemptAt: { $lte: new Date(now.getTime() - WEBHOOK_OVERDUE_AFTER_MS) },
    }),
  ]);

  return {
    lastDeliveredAt: lastDelivered?.deliveredAt ?? null,
    lastRetriedDeliveryAt: lastRetried?.deliveredAt ?? null,
    overdueCount,
  };
}

/** One job by its id (which is also its eventId). `id` must already be validated. */
export async function getWebhookJob(id: string): Promise<WebhookJob> {
  const jobs = await getWebhookJobsCollection();
  const document = await jobs.findOne({ _id: new ObjectId(id) });
  if (!document) {
    throw new NotFoundError("Webhook job not found");
  }
  return toWebhookJob(document);
}

/**
 * Gives a failed job a fresh set of attempts, starting now. Use it once the
 * receiver is fixed. Only failed jobs can be requeued; the check and the
 * change are one atomic update, so two clicks requeue it once. The payload,
 * and so the eventId, stay the same.
 */
export async function requeueFailedWebhookJob(id: string): Promise<WebhookJob> {
  const jobs = await getWebhookJobsCollection();
  const _id = new ObjectId(id);
  const now = new Date();

  const requeued = await jobs.findOneAndUpdate(
    { _id, status: "failed" },
    { $set: { status: "pending", attempts: 0, nextAttemptAt: now, updatedAt: now } },
    { returnDocument: "after" },
  );
  if (requeued) {
    return toWebhookJob(requeued);
  }

  const existing = await jobs.findOne({ _id });
  if (!existing) {
    throw new NotFoundError("Webhook job not found");
  }
  throw new ConflictError(`Only failed jobs can be retried; this one is ${existing.status}`);
}

/**
 * Requeues every failed job at once, for example after the receiver was down
 * for longer than the retry schedule. Returns how many were requeued.
 */
export async function requeueAllFailedWebhookJobs(): Promise<number> {
  const jobs = await getWebhookJobsCollection();
  const now = new Date();

  const update = await jobs.updateMany(
    { status: "failed" },
    { $set: { status: "pending", attempts: 0, nextAttemptAt: now, updatedAt: now } },
  );
  return update.modifiedCount;
}
