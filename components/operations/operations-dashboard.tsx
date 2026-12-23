"use client";

import { useCallback, useState, type ComponentProps } from "react";
import { useApiResource } from "@/components/admin/use-api-resource";
import { OperationsLimitations } from "@/components/operations/operations-limitations";
import { ENVIRONMENT_LABELS, formatIst, Pill, relativeTime, type Tone } from "@/components/operations/operations-ui";
import { ReadinessChecklist } from "@/components/operations/readiness-checklist";
import { WebhookJobsPanel } from "@/components/operations/webhook-jobs-panel";
import { Button } from "@/components/ui/button";
import {
  ArrowPathIcon,
  ChartColumnIcon,
  CheckCircleIcon,
  CloudIcon,
  DatabaseIcon,
  ExclamationCircleIcon,
  ShieldCheckIcon,
  SpinnerIcon,
  WebhookIcon,
} from "@/components/ui/icons";
import { fetchOperationsOverview, runOperationsHealthCheck } from "@/lib/api-client/operations";
import { cn } from "@/lib/utils/cn";
import type { HealthCheckReport, JobRun, OperationsOverview } from "@/types/operations";

function SectionHeading({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="mb-4">
      <h2 id={id} className="text-lg font-semibold tracking-[-0.01em] text-ops-ink">
        {title}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ops-secondary">{description}</p>
    </div>
  );
}

function Panel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-xl border border-ops-line bg-ops-surface shadow-[0_1px_2px_rgba(23,26,31,0.04)]", className)}
      {...props}
    />
  );
}

interface SummaryCard {
  title: string;
  value: string;
  tone: Tone;
  label: string;
  detail: string;
  icon: (props: ComponentProps<"svg">) => React.JSX.Element;
}

function summaryCards(data: OperationsOverview): SummaryCard[] {
  const { deployment, database, webhooks, automations } = data;
  const scheduled = automations["daily-summary"].lastScheduledRun;

  const deploymentCard: SummaryCard = (() => {
    if (deployment.environment !== "production") {
      return {
        title: "Deployment",
        value: ENVIRONMENT_LABELS[deployment.environment],
        tone: "warning",
        label: "Not verified",
        detail: "Cron schedules can only be confirmed on the production deployment.",
        icon: CloudIcon,
      };
    }
    if (scheduled?.outcome === "succeeded") {
      return {
        title: "Deployment",
        value: "Production",
        tone: "success",
        label: "Scheduled run recorded",
        detail: `The scheduler last ran the daily summary on ${formatIst(scheduled.startedAt)}.`,
        icon: CloudIcon,
      };
    }
    return {
      title: "Deployment",
      value: "Production",
      tone: "warning",
      label: scheduled ? "Last scheduled run failed" : "Not verified",
      detail: scheduled
        ? `The last scheduled run failed: ${scheduled.detail}`
        : "Cron schedules have not yet been confirmed on the deployed environment.",
      icon: CloudIcon,
    };
  })();

  const webhookTone: Tone = !webhooks.configured || webhooks.counts.failed > 0 || webhooks.overdueCount > 0
    ? "warning"
    : "info";

  const databaseCard: SummaryCard =
    database.topology === "replica-set" || database.topology === "sharded"
      ? {
          title: "Database",
          value: database.topology === "replica-set" ? "Replica set" : "Sharded cluster",
          tone: "success",
          label: "Transactions supported",
          detail:
            database.topology === "replica-set"
              ? `Connected to replica set ${database.replicaSetName}.`
              : "Connected to a sharded cluster.",
          icon: DatabaseIcon,
        }
      : {
          title: "Database",
          value: database.topology === "standalone" ? "Standalone" : "Unknown",
          tone: "danger",
          label: database.topology === "standalone" ? "Transactions unsupported" : "Type not confirmed",
          detail: "Transactions require a replica-set deployment. Status changes are refused otherwise.",
          icon: DatabaseIcon,
        };

  return [
    deploymentCard,
    {
      title: "Webhook delivery",
      value: "At-least-once",
      tone: webhookTone,
      label: !webhooks.configured
        ? "Destination not configured"
        : webhooks.counts.failed > 0
          ? `${webhooks.counts.failed} failed`
          : webhooks.overdueCount > 0
            ? `${webhooks.overdueCount} overdue`
            : "No failed jobs",
      detail: "Receivers should deduplicate events using eventId.",
      icon: WebhookIcon,
    },
    {
      title: "Daily summary",
      value: "Logs only",
      tone: "warning",
      label: "Not emailed",
      detail: "Summary is generated and logged; email delivery is not configured.",
      icon: ChartColumnIcon,
    },
    databaseCard,
  ];
}

function RunLine({ label, run, empty, now }: { label: string; run: JobRun | null; empty: string; now: number }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">{label}</dt>
      <dd className="text-sm text-ops-ink">
        {run ? (
          <>
            <span className="tabular-nums">{formatIst(run.startedAt)}</span>
            <span className="text-ops-secondary"> · {relativeTime(run.startedAt, now)}</span>
            <span
              className={cn(
                "ml-2 text-xs font-medium",
                run.outcome === "succeeded" ? "text-ops-success" : "text-ops-danger",
              )}
            >
              {run.outcome === "succeeded" ? "Succeeded" : "Failed"}
            </span>
          </>
        ) : (
          <span className="text-ops-secondary">{empty}</span>
        )}
      </dd>
    </div>
  );
}

function HealthCheckResults({ report }: { report: HealthCheckReport }) {
  const tone: Record<HealthCheckReport["status"], Tone> = { pass: "success", warn: "warning", fail: "danger" };
  const label = { pass: "All checks passed", warn: "Passed with warnings", fail: "Some checks failed" };

  return (
    <Panel className="mt-6 p-5 sm:p-6" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ops-ink">Health check results</h2>
          <p className="mt-1 text-sm text-ops-secondary">
            Run {formatIst(report.checkedAt)} in {ENVIRONMENT_LABELS[report.environment]}, took{" "}
            <span className="tabular-nums">{report.durationMs} ms</span>. Read-only: nothing was changed.
          </p>
        </div>
        <Pill tone={tone[report.status]}>{label[report.status]}</Pill>
      </div>
      <ul className="mt-4 divide-y divide-ops-line">
        {report.checks.map((check) => (
          <li key={check.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
            <span className="flex items-center gap-2 text-sm font-medium text-ops-ink sm:w-64 sm:shrink-0">
              {check.status === "pass" ? (
                <CheckCircleIcon className="size-4 text-ops-success" />
              ) : (
                <ExclamationCircleIcon
                  className={cn("size-4", check.status === "fail" ? "text-ops-danger" : "text-ops-warning")}
                />
              )}
              {check.label}
            </span>
            <span className="text-sm text-ops-secondary">{check.summary}</span>
            <span className="text-xs tabular-nums text-ops-muted sm:ml-auto">
              {check.status === "pass" ? "Pass" : check.status === "warn" ? "Warning" : "Fail"} · {check.durationMs} ms
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function OperationsDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const load = useCallback((signal: AbortSignal) => fetchOperationsOverview(signal), []);
  const { data, latestData, isLoading, error } = useApiResource(`operations-${reloadKey}`, load);
  const overview = data ?? latestData;

  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<HealthCheckReport | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  async function handleHealthCheck() {
    setChecking(true);
    setCheckError(null);
    const result = await runOperationsHealthCheck();
    if (result.ok) {
      setReport(result.data);
    } else {
      setReport(null);
      setCheckError(result.message);
    }
    setChecking(false);
    reload();
  }

  // Relative times are measured from when the data was loaded, so rendering stays pure.
  const now = overview ? Date.parse(overview.generatedAt) : 0;

  const topbar = (
    <>
      {overview && (
        <Pill tone={overview.deployment.environment === "production" ? "success" : "neutral"} className="hidden sm:inline-flex">
          {ENVIRONMENT_LABELS[overview.deployment.environment]}
        </Pill>
      )}
      <span className="hidden text-xs tabular-nums text-ops-secondary md:inline">
        {overview ? `Refreshed ${formatIst(overview.generatedAt)}` : "Not loaded"}
      </span>
      <button
        type="button"
        onClick={reload}
        disabled={isLoading}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-ops-line bg-ops-surface px-3 py-1.5 text-sm font-medium text-ops-ink transition-colors duration-150 hover:bg-ops-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ArrowPathIcon className={cn("size-4", isLoading && "motion-safe:animate-spin")} />
        Refresh
      </button>
    </>
  );

  return (
    <div>
        <div className="mb-6 flex flex-wrap items-center justify-end gap-3">
          {topbar}
        </div>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ops-muted">System / Operations</p>
            <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ops-ink">
              Operations health
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ops-secondary">
              Monitor LeadDesk automations, delivery reliability, and deployment readiness.
            </p>
          </div>
          <Button
            onClick={handleHealthCheck}
            isLoading={checking}
            loadingText="Running checks…"
            className="bg-ops-accent px-4 py-2.5 shadow-none hover:bg-ops-accent-hover focus-visible:outline-ops-accent disabled:hover:bg-ops-accent"
          >
            <ShieldCheckIcon className="size-4" />
            Run health check
          </Button>
        </div>

        {checkError && (
          <p role="alert" className="mt-4 rounded-lg bg-ops-danger-bg px-4 py-3 text-sm text-ops-danger">
            The health check could not run: {checkError}
          </p>
        )}

        {error && !overview && (
          <Panel className="mt-8 p-6" role="alert">
            <p className="text-sm font-medium text-ops-danger">Operations data could not be loaded.</p>
            <p className="mt-1 text-sm text-ops-secondary">{error}</p>
            <Button variant="secondary" onClick={reload} className="mt-4">
              Try again
            </Button>
          </Panel>
        )}

        {!overview && isLoading && (
          <div className="mt-8 flex items-center gap-2 text-sm text-ops-secondary" aria-live="polite">
            <SpinnerIcon className="size-4 motion-safe:animate-spin" />
            Loading recorded status…
          </div>
        )}

        {error && overview && (
          <p role="alert" className="mt-4 rounded-lg bg-ops-warning-bg px-4 py-3 text-sm text-ops-warning">
            Refresh failed: {error}. Showing the last loaded data.
          </p>
        )}

        {report && <HealthCheckResults report={report} />}

        {overview && (
          <>
            <section aria-label="Status summary" className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {summaryCards(overview).map((card) => (
                <Panel key={card.title} className="flex flex-col p-5 transition-colors duration-150 hover:border-[#d6d3cc]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">{card.title}</p>
                    <card.icon className="size-[18px] text-ops-muted" />
                  </div>
                  <p className="mt-3 text-xl font-semibold tracking-[-0.01em] text-ops-ink">{card.value}</p>
                  <div className="mt-2">
                    <Pill tone={card.tone}>{card.label}</Pill>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ops-secondary">{card.detail}</p>
                </Panel>
              ))}
            </section>

            <section aria-labelledby="automation-status" className="mt-10">
              <SectionHeading
                id="automation-status"
                title="Automation status"
                description="A concise view of the scheduled and event-driven jobs, based on recorded runs only."
              />
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[15px] font-semibold text-ops-ink">Daily lead summary</h3>
                      <p className="mt-1 text-sm text-ops-secondary">Daily at 18:30 Asia/Kolkata (13:00 UTC)</p>
                    </div>
                    <Pill tone={overview.automations["daily-summary"].lastScheduledRun?.outcome === "succeeded" ? "success" : "warning"}>
                      {overview.automations["daily-summary"].lastScheduledRun?.outcome === "succeeded"
                        ? "Scheduled run recorded"
                        : "Not verified in production"}
                    </Pill>
                  </div>
                  {!overview.cronSecretConfigured && (
                    <p className="mt-3 text-sm text-ops-danger">CRON_SECRET is not configured, so scheduled calls are refused.</p>
                  )}
                  <dl className="mt-4 space-y-2.5 border-t border-ops-line pt-4">
                    <RunLine
                      label="Last run"
                      run={overview.automations["daily-summary"].lastRun}
                      empty="No verified run yet"
                      now={now}
                    />
                    <RunLine
                      label="Last scheduled run"
                      run={overview.automations["daily-summary"].lastScheduledRun}
                      empty="No verified run yet"
                      now={now}
                    />
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">Next run</dt>
                      <dd className="text-sm text-ops-secondary">Not available</dd>
                    </div>
                  </dl>
                  <p className="mt-4 text-xs leading-relaxed text-ops-muted">
                    Status counts reflect each lead&apos;s status when the summary runs, not at the end of the reporting day.
                  </p>
                </Panel>

                <Panel className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[15px] font-semibold text-ops-ink">Qualified lead webhook</h3>
                      <p className="mt-1 text-sm text-ops-secondary">
                        When a lead transitions to qualified · delivery check every 15 minutes
                      </p>
                    </div>
                    <Pill tone="info">Durable outbox</Pill>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(["pending", "processing", "delivered", "failed"] as const).map((status) => (
                      <div key={status} className="rounded-lg bg-ops-alt px-3 py-2.5">
                        <dt className="text-xs capitalize text-ops-secondary">{status}</dt>
                        <dd className="mt-0.5 text-xl font-semibold tabular-nums text-ops-ink">
                          {overview.webhooks.counts[status]}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <dl className="mt-4 space-y-2.5 border-t border-ops-line pt-4">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">Last delivery</dt>
                      <dd className="text-sm text-ops-ink">
                        {overview.webhooks.lastDeliveredAt ? (
                          <span className="tabular-nums">{formatIst(overview.webhooks.lastDeliveredAt)}</span>
                        ) : (
                          <span className="text-ops-secondary">No delivery recorded</span>
                        )}
                      </dd>
                    </div>
                    <RunLine
                      label="Last delivery run"
                      run={overview.automations["webhook-deliveries"].lastRun}
                      empty="No delivery run recorded"
                      now={now}
                    />
                  </dl>
                  <p className="mt-4 text-xs leading-relaxed text-ops-muted">
                    {overview.webhooks.configured
                      ? `Destination configured${overview.webhooks.signingEnabled ? ", signing enabled" : ", signing not enabled"}.`
                      : "WEBHOOK_URL is not configured. Jobs are kept and sent once it is set."}
                    {overview.webhooks.overdueCount > 0 &&
                      ` ${overview.webhooks.overdueCount} ${overview.webhooks.overdueCount === 1 ? "job is" : "jobs are"} overdue.`}
                  </p>
                </Panel>
              </div>
            </section>

            <WebhookJobsPanel jobs={overview.webhooks.recentFailed} failedCount={overview.webhooks.counts.failed} onChanged={reload} />

            <OperationsLimitations limitations={overview.limitations} />

            <ReadinessChecklist items={overview.readiness} onChanged={reload} />

            <footer className="mt-12 border-t border-ops-line pt-5 text-xs leading-relaxed text-ops-secondary">
              Last updated <span className="tabular-nums">{formatIst(overview.generatedAt)}</span> ·{" "}
              {ENVIRONMENT_LABELS[overview.deployment.environment]}
              {overview.deployment.commit && ` · commit ${overview.deployment.commit}`}. Operational status is based on
              recorded checks and stored records, not assumptions.
            </footer>
          </>
        )}
    </div>
  );
}
