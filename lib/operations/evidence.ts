import type { DatabaseStatus, DeploymentInfo, JobRun } from "@/types/operations";

/** Everything the Operations page's statuses are derived from. Nothing else is assumed. */
export interface OperationsEvidence {
  deployment: DeploymentInfo;
  database: DatabaseStatus;
  dailySummary: { lastRun: JobRun | null; scheduledRuns: JobRun[] };
  webhookDeliveries: { lastRun: JobRun | null; scheduledRuns: JobRun[] };
  webhooks: {
    lastDeliveredAt: string | null;
    lastRetriedDeliveryAt: string | null;
    failedCount: number;
  };
}

/** Two consecutive scheduled runs at most this far apart show the 15-minute cadence works. */
export const FIFTEEN_MINUTE_CADENCE_TOLERANCE_MS = 20 * 60 * 1000;

/** The latest scheduled production run of the daily summary, if it succeeded. */
export function verifiedScheduledSummaryRun(evidence: OperationsEvidence): JobRun | null {
  const latest = evidence.dailySummary.scheduledRuns[0];
  return latest?.outcome === "succeeded" ? latest : null;
}

/** The later of two consecutive scheduled webhook runs, if they were 15 minutes or so apart. */
export function observedFifteenMinuteCadence(evidence: OperationsEvidence): JobRun | null {
  const [latest, previous] = evidence.webhookDeliveries.scheduledRuns;
  if (!latest || !previous) return null;
  const gap = Date.parse(latest.startedAt) - Date.parse(previous.startedAt);
  return gap <= FIFTEEN_MINUTE_CADENCE_TOLERANCE_MS ? latest : null;
}
