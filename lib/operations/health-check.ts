import "server-only";
import {
  getCronEnv,
  getDatabaseEnv,
  getDeploymentInfo,
  getRateLimitEnv,
  getSessionEnv,
  getWebhookEnv,
} from "@/lib/config/env";
import { getDb } from "@/lib/db/mongodb";
import { getDatabaseStatus, supportsTransactions } from "@/lib/operations/database-status";
import { createRedisClient } from "@/lib/rate-limit/redis";
import { getWebhookActivity } from "@/lib/webhooks/webhook-jobs";
import type { HealthCheckReport, HealthCheckResult, HealthCheckStatus } from "@/types/operations";

interface CheckOutcome {
  status: HealthCheckStatus;
  summary: string;
}

interface Check {
  id: string;
  label: string;
  /** Summary shown when the check throws; details go to the server log only. */
  failure: string;
  run: (now: Date) => Promise<CheckOutcome>;
}

function checkConfiguration(label: string, read: () => unknown): CheckOutcome {
  try {
    read();
    return { status: "pass", summary: `${label} is configured.` };
  } catch (error) {
    // The configuration error names the variable and the rule, never the value.
    const problem = error instanceof Error ? error.message.split("\n")[1]?.replace(/^\s*-\s*/, "") : undefined;
    return { status: "fail", summary: problem ?? `${label} is not configured.` };
  }
}

const CHECKS: Check[] = [
  {
    id: "database",
    label: "Database connection",
    failure: "The database did not respond. Details are in the server logs.",
    run: async () => {
      getDatabaseEnv();
      const started = Date.now();
      await (await getDb()).command({ ping: 1 });
      return { status: "pass", summary: `MongoDB answered a ping in ${Date.now() - started} ms.` };
    },
  },
  {
    id: "database-topology",
    label: "Database supports transactions",
    failure: "The database type could not be determined.",
    run: async () => {
      const status = await getDatabaseStatus();
      return supportsTransactions(status)
        ? {
            status: "pass",
            summary:
              status.topology === "replica-set"
                ? `Replica set "${status.replicaSetName}": transactions are supported.`
                : "Sharded cluster: transactions are supported.",
          }
        : { status: "fail", summary: "The database is a standalone server, so status changes are refused." };
    },
  },
  {
    id: "rate-limit-store",
    label: "Rate-limit store",
    failure: "Redis did not respond, so enquiries and sign-ins are being refused.",
    run: async () => {
      getRateLimitEnv();
      const reply = await createRedisClient().ping();
      return reply === "PONG"
        ? { status: "pass", summary: "Redis answered a ping." }
        : { status: "warn", summary: "Redis answered, but not with the expected reply." };
    },
  },
  {
    id: "session-config",
    label: "Admin sessions",
    failure: "The session configuration could not be checked.",
    run: async () => checkConfiguration("SESSION_SECRET", getSessionEnv),
  },
  {
    id: "cron-config",
    label: "Scheduled jobs",
    failure: "The scheduled-job configuration could not be checked.",
    run: async () => checkConfiguration("CRON_SECRET", getCronEnv),
  },
  {
    id: "webhook-config",
    label: "Webhook destination",
    failure: "The webhook configuration could not be checked.",
    run: async () => {
      const outcome = checkConfiguration("WEBHOOK_URL", getWebhookEnv);
      return outcome.status === "fail"
        ? { status: "fail", summary: `${outcome.summary} Queued webhooks wait until it is set.` }
        : outcome;
    },
  },
  {
    id: "webhook-backlog",
    label: "Webhook backlog",
    failure: "The webhook backlog could not be read.",
    run: async (now) => {
      const { overdueCount } = await getWebhookActivity(now);
      return overdueCount === 0
        ? { status: "pass", summary: "No webhook has waited longer than the delivery schedule allows." }
        : {
            status: "warn",
            summary: `${overdueCount} ${overdueCount === 1 ? "webhook is" : "webhooks are"} overdue for delivery. Check that the delivery schedule runs.`,
          };
    },
  },
];

async function runCheck(check: Check, now: Date): Promise<HealthCheckResult> {
  const started = Date.now();
  let outcome: CheckOutcome;
  try {
    outcome = await check.run(now);
  } catch (error) {
    console.error(`Health check "${check.id}" failed:`, error instanceof Error ? error.message : error);
    outcome = { status: "fail", summary: check.failure };
  }
  return { id: check.id, label: check.label, ...outcome, durationMs: Date.now() - started };
}

const SEVERITY: Record<HealthCheckStatus, number> = { pass: 0, warn: 1, fail: 2 };

/**
 * Safe, read-only checks: database ping and type, Redis ping, configuration
 * validity and the webhook backlog. Nothing is written, sent or changed, and
 * no configuration value is returned.
 */
export async function runHealthCheck(now: Date = new Date()): Promise<HealthCheckReport> {
  const started = Date.now();
  const checks = await Promise.all(CHECKS.map((check) => runCheck(check, now)));
  const status = checks.reduce<HealthCheckStatus>(
    (worst, check) => (SEVERITY[check.status] > SEVERITY[worst] ? check.status : worst),
    "pass",
  );

  return {
    checkedAt: now.toISOString(),
    environment: getDeploymentInfo().environment,
    status,
    durationMs: Date.now() - started,
    checks,
  };
}
