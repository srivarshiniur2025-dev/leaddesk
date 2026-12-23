import type { ObjectId } from "mongodb";
import type { LeadBudget } from "@/types/lead";

export const WEBHOOK_JOB_STATUSES = ["pending", "processing", "delivered", "failed"] as const;

/**
 * - pending: waiting for its first attempt or its next retry (`nextAttemptAt`)
 * - processing: claimed by a worker that is sending it right now
 * - delivered: the receiver answered with a 2xx status
 * - failed: every attempt failed; it won't be retried unless someone requeues it
 */
export type WebhookJobStatus = (typeof WEBHOOK_JOB_STATUSES)[number];

export type WebhookEvent = "lead.qualified";

/** JSON body POSTed to WEBHOOK_URL when a lead becomes qualified. */
export interface LeadQualifiedPayload {
  event: "lead.qualified";
  /** Unique per event, so a receiver can ignore a repeated delivery. */
  eventId: string;
  leadId: string;
  name: string;
  email: string;
  company: string;
  budget: LeadBudget;
  status: "qualified";
  /** When the lead became qualified (ISO 8601, UTC). */
  timestamp: string;
}

/** A webhook delivery job in the outbox collection, as stored in MongoDB. */
export interface WebhookJobDocument {
  _id: ObjectId;
  event: WebhookEvent;
  leadId: ObjectId;
  /** Snapshot of the lead taken when the event happened. */
  payload: LeadQualifiedPayload;
  status: WebhookJobStatus;
  /** Delivery attempts started so far. */
  attempts: number;
  /** Earliest time the next attempt may start; null once delivered or failed. */
  nextAttemptAt: Date | null;
  /** While processing: when the worker's claim expires and another worker may take over. */
  lockedUntil: Date | null;
  /** While processing: identifies the worker holding the claim. */
  lockId: string | null;
  lastAttemptAt: Date | null;
  lastError: string | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A webhook job as returned by the admin API. */
export interface WebhookJob {
  id: string;
  /** The payload's eventId: the same for every attempt and manual retry of this job. */
  eventId: string;
  event: WebhookEvent;
  leadId: string;
  status: WebhookJobStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
  payload: LeadQualifiedPayload;
}

/** Number of jobs in each state, across the whole outbox. */
export type WebhookJobCounts = Record<WebhookJobStatus, number>;
