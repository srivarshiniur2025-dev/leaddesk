import "server-only";
import { MongoServerError, type Collection } from "mongodb";
import type { LeadDocument } from "@/types/lead";
import type { JobRunDocument, ReadinessRecordDocument } from "@/types/operations";
import type { WebhookJobDocument } from "@/types/webhook";
import { getDb } from "@/lib/db/mongodb";

export const COLLECTIONS = {
  leads: "leads",
  webhookJobs: "webhook_jobs",
  jobRuns: "job_runs",
  readinessRecords: "readiness_records",
} as const;

const LEGACY_EMAIL_INDEX = "email_unique";
/** Run records older than this are removed by MongoDB automatically. */
export const JOB_RUN_RETENTION_DAYS = 90;

let leadsCollectionReady: Promise<void> | undefined;
let webhookJobsCollectionReady: Promise<void> | undefined;
let jobRunsCollectionReady: Promise<void> | undefined;

async function dropIndexIfPresent(
  leads: Collection<LeadDocument>,
  name: string,
): Promise<void> {
  try {
    await leads.dropIndex(name);
  } catch (error) {
    if (!(error instanceof MongoServerError && error.codeName === "IndexNotFound")) {
      throw error;
    }
  }
}

async function prepareLeadsCollection(leads: Collection<LeadDocument>): Promise<void> {
  // createIndexes is a no-op for indexes that already exist. The unique
  // duplicate-key indexes are what make duplicate detection reliable when two
  // submissions arrive at the same moment; they only cover leads that still
  // hold a key. The others serve the dashboard's newest-first list with and
  // without a status or budget filter.
  await leads.createIndexes([
    {
      key: { "duplicateKeys.email": 1 },
      name: "duplicate_email_unique",
      unique: true,
      partialFilterExpression: { "duplicateKeys.email": { $exists: true } },
    },
    {
      key: { "duplicateKeys.phone": 1 },
      name: "duplicate_phone_unique",
      unique: true,
      partialFilterExpression: { "duplicateKeys.phone": { $exists: true } },
    },
    { key: { createdAt: -1, _id: -1 }, name: "created_at_desc" },
    { key: { status: 1, createdAt: -1 }, name: "status_created_at_desc" },
    { key: { budget: 1, createdAt: -1 }, name: "budget_created_at_desc" },
  ]);

  // Earlier versions allowed only one lead per email. A repeat submission
  // after 24 hours now creates a new lead, so leads can share an email.
  await dropIndexIfPresent(leads, LEGACY_EMAIL_INDEX);

  // Leads saved before status history existed get one entry: the status they
  // were created with (always "new" then), dated when they were created.
  // Matches nothing once every lead has a history.
  await leads.updateMany({ statusHistory: { $exists: false } }, [
    { $set: { statusHistory: [{ status: "$status", changedAt: "$createdAt" }] } },
  ]);
}

async function prepareWebhookJobsCollection(
  jobs: Collection<WebhookJobDocument>,
): Promise<void> {
  // The first finds jobs that are due (pending, or processing with an expired
  // claim); the others list jobs for the admin API, newest first.
  await jobs.createIndexes([
    { key: { status: 1, nextAttemptAt: 1 }, name: "status_next_attempt" },
    { key: { status: 1, lockedUntil: 1 }, name: "status_locked_until" },
    { key: { createdAt: -1, _id: -1 }, name: "created_at_desc" },
    { key: { status: 1, createdAt: -1 }, name: "status_created_at_desc" },
    { key: { status: 1, deliveredAt: -1 }, name: "status_delivered_at_desc" },
  ]);
}

/** Runs the setup once per server process; a failed attempt is retried on the next call. */
function ensureLeadsCollectionReady(leads: Collection<LeadDocument>): Promise<void> {
  leadsCollectionReady ??= prepareLeadsCollection(leads).catch((error: unknown) => {
    leadsCollectionReady = undefined;
    throw error;
  });

  return leadsCollectionReady;
}

function ensureWebhookJobsCollectionReady(jobs: Collection<WebhookJobDocument>): Promise<void> {
  webhookJobsCollectionReady ??= prepareWebhookJobsCollection(jobs).catch((error: unknown) => {
    webhookJobsCollectionReady = undefined;
    throw error;
  });

  return webhookJobsCollectionReady;
}

export async function getLeadsCollection(): Promise<Collection<LeadDocument>> {
  const db = await getDb();
  const leads = db.collection<LeadDocument>(COLLECTIONS.leads);
  await ensureLeadsCollectionReady(leads);
  return leads;
}

/** The webhook outbox: one document per event that must be delivered. */
export async function getWebhookJobsCollection(): Promise<Collection<WebhookJobDocument>> {
  const db = await getDb();
  const jobs = db.collection<WebhookJobDocument>(COLLECTIONS.webhookJobs);
  await ensureWebhookJobsCollectionReady(jobs);
  return jobs;
}

async function prepareJobRunsCollection(runs: Collection<JobRunDocument>): Promise<void> {
  // Latest run per job (and per trigger), plus automatic clean-up of old records.
  await runs.createIndexes([
    { key: { job: 1, startedAt: -1 }, name: "job_started_at_desc" },
    { key: { job: 1, trigger: 1, environment: 1, startedAt: -1 }, name: "job_trigger_env_started_at_desc" },
    {
      key: { startedAt: 1 },
      name: "started_at_ttl",
      expireAfterSeconds: JOB_RUN_RETENTION_DAYS * 24 * 60 * 60,
    },
  ]);
}

/** One record per call of a scheduled endpoint that passed the CRON_SECRET check. */
export async function getJobRunsCollection(): Promise<Collection<JobRunDocument>> {
  const db = await getDb();
  const runs = db.collection<JobRunDocument>(COLLECTIONS.jobRuns);
  jobRunsCollectionReady ??= prepareJobRunsCollection(runs).catch((error: unknown) => {
    jobRunsCollectionReady = undefined;
    throw error;
  });
  await jobRunsCollectionReady;
  return runs;
}

/** Release-readiness checks an admin recorded by hand, one document per checklist item. */
export async function getReadinessRecordsCollection(): Promise<Collection<ReadinessRecordDocument>> {
  const db = await getDb();
  return db.collection<ReadinessRecordDocument>(COLLECTIONS.readinessRecords);
}
