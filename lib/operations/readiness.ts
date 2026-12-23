import "server-only";
import { getDeploymentInfo } from "@/lib/config/env";
import { getReadinessRecordsCollection } from "@/lib/db/collections";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { verifiedScheduledSummaryRun, type OperationsEvidence } from "@/lib/operations/evidence";
import type { ReadinessItem, ReadinessRecordDocument, ReadinessState } from "@/types/operations";

type AutomaticAssessment = Pick<ReadinessItem, "state" | "evidence" | "updatedAt">;

interface ReadinessDefinition {
  id: string;
  label: string;
  /** Present for items the system can check itself; those can't be set by hand. */
  assess?: (evidence: OperationsEvidence) => AutomaticAssessment;
}

const DEFINITIONS: ReadinessDefinition[] = [
  {
    id: "application-deployed",
    label: "Application deployed",
    assess: ({ deployment }) => {
      if (deployment.environment === "production") {
        return {
          state: "verified",
          evidence: deployment.commit
            ? `This page is served by a Vercel production deployment (commit ${deployment.commit}).`
            : "This page is served by a Vercel production deployment.",
          updatedAt: null,
        };
      }
      if (deployment.environment === "preview" || deployment.environment === "development") {
        return {
          state: "in_progress",
          evidence: `Running on a Vercel ${deployment.environment} deployment, not production.`,
          updatedAt: null,
        };
      }
      return { state: "not_checked", evidence: "Running locally; no deployment is detected.", updatedAt: null };
    },
  },
  { id: "admin-login", label: "Admin login verified" },
  { id: "lead-submission", label: "Lead submission verified" },
  { id: "duplicate-detection", label: "Duplicate detection verified" },
  { id: "rate-limiting", label: "Rate limiting verified" },
  { id: "csv-export", label: "CSV export verified" },
  {
    id: "webhook-delivery",
    label: "Webhook delivery and retry verified",
    assess: ({ webhooks }) => {
      if (webhooks.lastRetriedDeliveryAt) {
        return {
          state: "verified",
          evidence: "A webhook was delivered after at least one failed attempt, so delivery and retry both worked.",
          updatedAt: webhooks.lastRetriedDeliveryAt,
        };
      }
      if (webhooks.lastDeliveredAt) {
        return {
          state: "in_progress",
          evidence: "Delivery has succeeded; a successful retry hasn't been recorded yet.",
          updatedAt: webhooks.lastDeliveredAt,
        };
      }
      if (webhooks.failedCount > 0) {
        return {
          state: "blocked",
          evidence: `No delivery has succeeded, and ${webhooks.failedCount} failed ${webhooks.failedCount === 1 ? "job needs" : "jobs need"} attention.`,
          updatedAt: null,
        };
      }
      return { state: "not_checked", evidence: "No webhook delivery has been recorded.", updatedAt: null };
    },
  },
  {
    id: "daily-cron",
    label: "Daily cron run verified",
    assess: (evidence) => {
      const verified = verifiedScheduledSummaryRun(evidence);
      if (verified) {
        return {
          state: "verified",
          evidence: "Vercel's scheduler ran the daily summary successfully in production.",
          updatedAt: verified.startedAt,
        };
      }
      const scheduled = evidence.dailySummary.scheduledRuns[0];
      if (scheduled) {
        return {
          state: "blocked",
          evidence: `The last scheduled run failed: ${scheduled.detail}`,
          updatedAt: scheduled.startedAt,
        };
      }
      const lastRun = evidence.dailySummary.lastRun;
      if (lastRun?.outcome === "succeeded") {
        return {
          state: "in_progress",
          evidence: `The endpoint worked when called manually (${lastRun.environment}); no scheduled production run is recorded.`,
          updatedAt: lastRun.startedAt,
        };
      }
      return { state: "not_checked", evidence: "No scheduled production run has been recorded.", updatedAt: null };
    },
  },
  { id: "test-suite", label: "Automated test suite passed" },
  {
    id: "git-pushed",
    label: "Git changes committed and pushed",
    assess: ({ deployment }) =>
      deployment.commit
        ? {
            state: "verified",
            evidence: `This deployment was built from pushed commit ${deployment.commit}.`,
            updatedAt: null,
          }
        : {
            state: "not_checked",
            evidence: "Can only be confirmed on a Git-based Vercel deployment.",
            updatedAt: null,
          },
  },
];

export const MANUAL_READINESS_ITEM_IDS = DEFINITIONS.filter((item) => !item.assess).map((item) => item.id);
export const READINESS_ITEM_IDS = DEFINITIONS.map((item) => item.id);

/** The checklist: automatic items from evidence, manual items from what an admin recorded. */
export async function getReadinessItems(evidence: OperationsEvidence): Promise<ReadinessItem[]> {
  const records = await (await getReadinessRecordsCollection())
    .find({ _id: { $in: MANUAL_READINESS_ITEM_IDS } })
    .toArray();
  const recordById = new Map(records.map((record) => [record._id, record]));

  return DEFINITIONS.map(({ id, label, assess }) => {
    if (assess) {
      return { id, label, source: "automatic", recordedIn: null, ...assess(evidence) };
    }
    const record = recordById.get(id);
    return {
      id,
      label,
      source: "manual",
      state: record?.state ?? "not_checked",
      evidence: record?.note ?? null,
      updatedAt: record?.updatedAt.toISOString() ?? null,
      recordedIn: record?.recordedIn ?? null,
    };
  });
}

/**
 * Records the outcome of a manual check. Automatic items can't be set by
 * hand. `id` must be a known item id, already validated.
 */
export async function recordManualReadiness(
  id: string,
  state: ReadinessState,
  note: string | null,
): Promise<ReadinessRecordDocument> {
  if (!READINESS_ITEM_IDS.includes(id)) {
    throw new NotFoundError("Unknown readiness item");
  }
  if (!MANUAL_READINESS_ITEM_IDS.includes(id)) {
    throw new ConflictError("This item is checked automatically and can't be set by hand");
  }

  const record: ReadinessRecordDocument = {
    _id: id,
    state,
    note,
    recordedIn: getDeploymentInfo().environment,
    updatedAt: new Date(),
  };
  await (await getReadinessRecordsCollection()).replaceOne({ _id: id }, record, { upsert: true });
  return record;
}
