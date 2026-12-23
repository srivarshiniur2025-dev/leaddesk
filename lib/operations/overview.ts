import "server-only";
import { getCronEnv, getDeploymentInfo, getWebhookEnv } from "@/lib/config/env";
import { getDatabaseStatus } from "@/lib/operations/database-status";
import type { OperationsEvidence } from "@/lib/operations/evidence";
import { getJobRunHistory } from "@/lib/operations/job-runs";
import { assessLimitations } from "@/lib/operations/limitations";
import { getReadinessItems } from "@/lib/operations/readiness";
import { SUMMARY_TIME_ZONE } from "@/lib/reports/daily-summary";
import { countWebhookJobsByStatus, getWebhookActivity, listWebhookJobs } from "@/lib/webhooks/webhook-jobs";
import type { OperationsOverview } from "@/types/operations";

/** Must match the schedules in vercel.json. */
export const DAILY_SUMMARY_SCHEDULE = "30 18 * * *";
export const WEBHOOK_DELIVERY_SCHEDULE = "*/15 * * * *";
const RECENT_FAILED_JOBS = 5;

function isConfigured(read: () => unknown): boolean {
  try {
    read();
    return true;
  } catch {
    return false;
  }
}

function signingEnabled(): boolean {
  try {
    return Boolean(getWebhookEnv().WEBHOOK_SIGNING_SECRET);
  } catch {
    return false;
  }
}

const toIso = (date: Date | null) => (date ? date.toISOString() : null);

/**
 * Everything the Operations page shows, gathered from recorded runs, the
 * webhook outbox, the database itself and the deployment's environment.
 * Configuration is reported as present or missing only; values never leave the server.
 */
export async function getOperationsOverview(now: Date = new Date()): Promise<OperationsOverview> {
  const deployment = getDeploymentInfo();
  const [database, dailySummary, webhookDeliveries, counts, activity, recentFailed] = await Promise.all([
    getDatabaseStatus(),
    getJobRunHistory("daily-summary"),
    getJobRunHistory("webhook-deliveries"),
    countWebhookJobsByStatus(),
    getWebhookActivity(now),
    listWebhookJobs({ status: "failed", limit: RECENT_FAILED_JOBS }),
  ]);

  const evidence: OperationsEvidence = {
    deployment,
    database,
    dailySummary,
    webhookDeliveries,
    webhooks: {
      lastDeliveredAt: toIso(activity.lastDeliveredAt),
      lastRetriedDeliveryAt: toIso(activity.lastRetriedDeliveryAt),
      failedCount: counts.failed,
    },
  };

  return {
    generatedAt: now.toISOString(),
    deployment,
    cronSecretConfigured: isConfigured(getCronEnv),
    automations: {
      "daily-summary": {
        schedule: DAILY_SUMMARY_SCHEDULE,
        timeZone: SUMMARY_TIME_ZONE,
        lastRun: dailySummary.lastRun,
        lastScheduledRun: dailySummary.scheduledRuns[0] ?? null,
      },
      "webhook-deliveries": {
        schedule: WEBHOOK_DELIVERY_SCHEDULE,
        timeZone: "UTC",
        lastRun: webhookDeliveries.lastRun,
        lastScheduledRun: webhookDeliveries.scheduledRuns[0] ?? null,
      },
    },
    webhooks: {
      configured: isConfigured(getWebhookEnv),
      signingEnabled: signingEnabled(),
      counts,
      lastDeliveredAt: evidence.webhooks.lastDeliveredAt,
      overdueCount: activity.overdueCount,
      recentFailed,
    },
    database,
    limitations: assessLimitations(evidence),
    readiness: await getReadinessItems(evidence),
  };
}
