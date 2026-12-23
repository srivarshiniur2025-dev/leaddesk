import {
  observedFifteenMinuteCadence,
  verifiedScheduledSummaryRun,
  type OperationsEvidence,
} from "@/lib/operations/evidence";
import type { Limitation, LimitationStatus } from "@/types/operations";

type LimitationContent = Omit<Limitation, "status" | "evidence" | "evidenceAt">;

interface Assessment {
  status: LimitationStatus;
  evidence: string;
  evidenceAt?: string | null;
}

interface LimitationDefinition extends LimitationContent {
  assess: (evidence: OperationsEvidence) => Assessment;
}

const DEFINITIONS: LimitationDefinition[] = [
  {
    id: "cron-verification",
    title: "Schedules not verified in production",
    severity: "high",
    description: "The Vercel schedules have not yet been deployed and observed running.",
    impact: "Scheduled automation cannot be considered operational until a real run is confirmed.",
    recommendedAction:
      "Deploy the configuration, trigger or wait for a scheduled run, and verify execution logs.",
    details:
      "vercel.json defines two Vercel Schedules (Beta): the daily summary at 18:30 Asia/Kolkata and webhook deliveries every 15 minutes. LeadDesk records every authenticated call to the scheduled endpoints. A run counts as verified only when Vercel's scheduler (user agent vercel-cron) called it in production and it succeeded.",
    assess: (evidence) => {
      const verified = verifiedScheduledSummaryRun(evidence);
      if (verified) {
        return {
          status: "resolved",
          evidence: "Vercel's scheduler ran the daily summary successfully in production.",
          evidenceAt: verified.startedAt,
        };
      }
      const latest = evidence.dailySummary.scheduledRuns[0];
      if (latest) {
        return {
          status: "open",
          evidence: `The last scheduled run in production failed: ${latest.detail}`,
          evidenceAt: latest.startedAt,
        };
      }
      return { status: "open", evidence: "No scheduled production run has been recorded." };
    },
  },
  {
    id: "hobby-schedule-limits",
    title: "Free-plan scheduling constraints",
    severity: "high",
    description:
      "The current Hobby scheduling restrictions may not support the desired 15-minute retry cadence.",
    impact: "Webhook retries may be delayed if they depend on an unsupported schedule.",
    recommendedAction:
      "Use a compatible external scheduler or queue, or select a plan that supports the required cadence.",
    details:
      "On the Hobby plan, Schedules may start up to 15 minutes late, and legacy Cron Jobs run at most once a day. Without the 15-minute delivery run, a failed webhook waits for the next status change or a manual retry.",
    assess: (evidence) => {
      const cadence = observedFifteenMinuteCadence(evidence);
      return cadence
        ? {
            status: "resolved",
            evidence: "Two consecutive scheduled delivery runs were recorded about 15 minutes apart.",
            evidenceAt: cadence.startedAt,
          }
        : { status: "open", evidence: "A 15-minute scheduled delivery cadence has not been observed." };
    },
  },
  {
    id: "webhook-duplicates",
    title: "Webhook delivery can repeat",
    severity: "medium",
    description: "Delivery is at-least-once, so a receiver may receive the same event more than once.",
    impact: "A receiver that does not deduplicate could process an event repeatedly.",
    recommendedAction: "Include a stable eventId and require receiver-side idempotency.",
    details:
      "If a worker stops after the receiver accepted an event but before the result is saved, the event is sent again once its 60-second claim expires. Every attempt and every manual retry of an event carries the same eventId, in the body and in the X-LeadDesk-Event-Id header.",
    assess: () => ({
      status: "mitigated",
      evidence:
        "Every event carries a stable eventId. Ignoring repeats remains the receiver's responsibility.",
    }),
  },
  {
    id: "job-management",
    title: "No dedicated job management screen",
    severity: "medium",
    description: "Failed jobs can currently be inspected and retried through the JSON API.",
    impact: "Non-technical admins have limited visibility and control.",
    recommendedAction: "Consider a protected admin interface for viewing and retrying failed jobs.",
    details:
      "This page shows job counts and the most recent failed jobs, and can retry one or all of them. The full job history, filters and per-job detail remain available to admins at /api/webhook-jobs.",
    assess: () => ({
      status: "mitigated",
      evidence: "Failed jobs can be reviewed and retried from this page. Full history is still API-only.",
    }),
  },
  {
    id: "summary-delivery",
    title: "Daily summary is logs-only",
    severity: "low",
    description: "The daily summary is written to application logs and is not emailed.",
    impact: "Staff must inspect logs or another connected reporting surface to see the summary.",
    recommendedAction: "Add an approved notification destination if email or chat delivery is required.",
    details:
      "GET /api/cron/daily returns the summary as JSON and writes it to the server logs as \"Daily lead summary: …\". No email or chat destination is configured.",
    assess: () => ({ status: "open", evidence: "No notification destination is configured." }),
  },
  {
    id: "status-semantics",
    title: "Status counts reflect current status",
    severity: "medium",
    description:
      "The summary counts each lead's status when the endpoint runs, rather than reconstructing its status at the end of the reporting day.",
    impact: "Counts can differ from a historical end-of-day snapshot.",
    recommendedAction: "Keep the current definition explicit or introduce status-history-based reporting.",
    details:
      "Each summary includes generatedAt, the moment its status counts were taken. Every lead keeps a timestamped statusHistory, so end-of-day statuses could be reconstructed later if needed.",
    assess: () => ({
      status: "mitigated",
      evidence: "The definition is explicit: every summary states when its status counts were taken.",
    }),
  },
  {
    id: "mongo-replica",
    title: "Transactions require a replica set",
    severity: "high",
    description:
      "MongoDB transactions require a replica-set or sharded deployment; a standalone server is insufficient.",
    impact: "Transaction-dependent flows may fail in an unsupported local database setup.",
    recommendedAction: "Verify against MongoDB Atlas or a local replica-set test environment.",
    details:
      "A status change and its webhook job are written in one transaction. On a standalone server, status changes are refused with 503 and nothing is written. MongoDB Atlas clusters are always replica sets.",
    assess: ({ database }) => {
      if (database.topology === "replica-set") {
        return {
          status: "resolved",
          evidence: `The connected database is a replica set (${database.replicaSetName}).`,
        };
      }
      if (database.topology === "sharded") {
        return { status: "resolved", evidence: "The connected database is a sharded cluster." };
      }
      if (database.topology === "standalone") {
        return {
          status: "open",
          evidence: "The connected database is a standalone server. Status changes will be refused.",
        };
      }
      return { status: "open", evidence: "The database type could not be determined." };
    },
  },
  {
    id: "git-state",
    title: "Changes not committed",
    severity: "high",
    description: "The current implementation has not yet been committed to Git.",
    impact: "There is no recorded version of the current work to review or submit.",
    recommendedAction: "Review changes, check for secrets, commit, and push to the intended repository.",
    details:
      "LeadDesk can only confirm this when it runs from a Git-based Vercel deployment, which reports the commit it was built from. A local server can't see the state of the repository.",
    assess: ({ deployment }) =>
      deployment.commit
        ? {
            status: "resolved",
            evidence: `This deployment was built from commit ${deployment.commit}${deployment.branch ? ` on ${deployment.branch}` : ""}.`,
          }
        : { status: "open", evidence: "No deployed commit is reported in this environment." },
  },
];

/** Every known limitation, with its status assessed from recorded evidence. */
export function assessLimitations(evidence: OperationsEvidence): Limitation[] {
  return DEFINITIONS.map(({ assess, ...content }) => {
    const { status, evidence: text, evidenceAt = null } = assess(evidence);
    return { ...content, status, evidence: text, evidenceAt };
  });
}
