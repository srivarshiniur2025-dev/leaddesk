import type { ObjectId } from "mongodb";
import type { WebhookJob, WebhookJobCounts } from "@/types/webhook";

/** Where this server is running, from Vercel's system environment variables. */
export type DeploymentEnvironment = "production" | "preview" | "development" | "local";

export interface DeploymentInfo {
  environment: DeploymentEnvironment;
  /** Short Git commit SHA of the deployment; only known on Git-based Vercel deployments. */
  commit: string | null;
  branch: string | null;
}

export const JOB_NAMES = ["daily-summary", "webhook-deliveries"] as const;
export type JobName = (typeof JOB_NAMES)[number];

/** "scheduler": sent by Vercel's scheduler (user agent vercel-cron). "manual": anything else with the secret. */
export type JobRunTrigger = "scheduler" | "manual";

/** One recorded call of a scheduled endpoint that passed the CRON_SECRET check. */
export interface JobRun {
  job: JobName;
  trigger: JobRunTrigger;
  outcome: "succeeded" | "failed";
  environment: DeploymentEnvironment;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  /** Short, non-sensitive description of the result, e.g. "4 leads" or the error message. */
  detail: string;
}

export interface JobStatus {
  /** Cron expression from vercel.json. */
  schedule: string;
  /** Time zone the schedule is written in. */
  timeZone: string;
  lastRun: JobRun | null;
  /** The most recent run started by the scheduler in production: the evidence that the schedule works. */
  lastScheduledRun: JobRun | null;
}

/** A JobRun as stored in the `job_runs` collection. */
export interface JobRunDocument extends Omit<JobRun, "startedAt" | "finishedAt"> {
  _id?: ObjectId;
  startedAt: Date;
  finishedAt: Date;
}

export type DatabaseTopology = "replica-set" | "sharded" | "standalone" | "unknown";

export interface DatabaseStatus {
  topology: DatabaseTopology;
  replicaSetName: string | null;
}

export interface WebhookOverview {
  /** WEBHOOK_URL is set and valid. The URL itself is never returned. */
  configured: boolean;
  signingEnabled: boolean;
  counts: WebhookJobCounts;
  lastDeliveredAt: string | null;
  /** Pending jobs whose retry time passed more than the allowed delay ago. */
  overdueCount: number;
  /** The most recent failed jobs, newest first. */
  recentFailed: WebhookJob[];
}

export const LIMITATION_SEVERITIES = ["high", "medium", "low"] as const;
export type LimitationSeverity = (typeof LIMITATION_SEVERITIES)[number];

export const LIMITATION_STATUSES = ["open", "mitigated", "resolved"] as const;
export type LimitationStatus = (typeof LIMITATION_STATUSES)[number];

export interface Limitation {
  id: string;
  title: string;
  severity: LimitationSeverity;
  status: LimitationStatus;
  description: string;
  impact: string;
  recommendedAction: string;
  /** Technical background shown when the row is expanded. */
  details: string;
  /** What the status is based on. */
  evidence: string;
  /** When the evidence was recorded, if it comes from a recorded event. */
  evidenceAt: string | null;
}

export const READINESS_STATES = ["not_checked", "in_progress", "verified", "blocked"] as const;
export type ReadinessState = (typeof READINESS_STATES)[number];

export interface ReadinessItem {
  id: string;
  label: string;
  /** "automatic": derived from recorded system evidence. "manual": recorded by an admin after checking by hand. */
  source: "automatic" | "manual";
  state: ReadinessState;
  /** What the state is based on: the system evidence, or the admin's note. */
  evidence: string | null;
  /** When the state was recorded or the evidence was produced. */
  updatedAt: string | null;
  /** Environment the manual check was recorded in. */
  recordedIn: DeploymentEnvironment | null;
}

/** A manual readiness check as stored in the `readiness_records` collection; `_id` is the item id. */
export interface ReadinessRecordDocument {
  _id: string;
  state: ReadinessState;
  note: string | null;
  recordedIn: DeploymentEnvironment;
  updatedAt: Date;
}

export interface OperationsOverview {
  generatedAt: string;
  deployment: DeploymentInfo;
  cronSecretConfigured: boolean;
  automations: Record<JobName, JobStatus>;
  webhooks: WebhookOverview;
  database: DatabaseStatus;
  limitations: Limitation[];
  readiness: ReadinessItem[];
}

export type HealthCheckStatus = "pass" | "warn" | "fail";

export interface HealthCheckResult {
  id: string;
  label: string;
  status: HealthCheckStatus;
  summary: string;
  durationMs: number;
}

export interface HealthCheckReport {
  checkedAt: string;
  environment: DeploymentEnvironment;
  status: HealthCheckStatus;
  durationMs: number;
  checks: HealthCheckResult[];
}
