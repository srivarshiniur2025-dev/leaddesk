import "server-only";
import { getDeploymentInfo } from "@/lib/config/env";
import { getJobRunsCollection } from "@/lib/db/collections";
import { AppError } from "@/lib/errors/app-error";
import type { JobName, JobRun, JobRunDocument, JobRunTrigger } from "@/types/operations";

const MAX_DETAIL_LENGTH = 300;

/** Vercel's scheduler sends `User-Agent: vercel-cron/1.0`. */
export function jobRunTrigger(request: Request): JobRunTrigger {
  return request.headers.get("user-agent")?.startsWith("vercel-cron/") ? "scheduler" : "manual";
}

/** A message that is safe to store and show to the admin: AppError messages only, never internals. */
export function describeJobError(error: unknown): string {
  return error instanceof AppError ? error.message : "Unexpected error (details are in the server logs)";
}

/**
 * Saves one run of a scheduled endpoint. Call it only after the CRON_SECRET
 * check passed, so unauthenticated calls are never recorded. Never throws:
 * a failure to record must not change the endpoint's own response.
 */
export async function recordJobRun({
  job,
  request,
  startedAt,
  outcome,
  detail,
}: {
  job: JobName;
  request: Request;
  startedAt: Date;
  outcome: JobRun["outcome"];
  detail: string;
}): Promise<void> {
  const finishedAt = new Date();
  try {
    const runs = await getJobRunsCollection();
    await runs.insertOne({
      job,
      trigger: jobRunTrigger(request),
      outcome,
      environment: getDeploymentInfo().environment,
      startedAt,
      finishedAt,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      detail: detail.slice(0, MAX_DETAIL_LENGTH),
    });
  } catch (error) {
    console.error(`Could not record the ${job} run:`, error instanceof Error ? error.message : error);
  }
}

export function toJobRun(document: JobRunDocument): JobRun {
  return {
    job: document.job,
    trigger: document.trigger,
    outcome: document.outcome,
    environment: document.environment,
    startedAt: document.startedAt.toISOString(),
    finishedAt: document.finishedAt.toISOString(),
    durationMs: document.durationMs,
    detail: document.detail,
  };
}

export interface JobRunHistory {
  lastRun: JobRun | null;
  /** Most recent production runs started by the scheduler, newest first (at most two). */
  scheduledRuns: JobRun[];
}

/** The latest run of `job`, and its latest scheduled runs in production. */
export async function getJobRunHistory(job: JobName): Promise<JobRunHistory> {
  const runs = await getJobRunsCollection();
  const [lastRun, scheduledRuns] = await Promise.all([
    runs.findOne({ job }, { sort: { startedAt: -1 } }),
    runs
      .find({ job, trigger: "scheduler", environment: "production" })
      .sort({ startedAt: -1 })
      .limit(2)
      .toArray(),
  ]);

  return {
    lastRun: lastRun ? toJobRun(lastRun) : null,
    scheduledRuns: scheduledRuns.map(toJobRun),
  };
}
