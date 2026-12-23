"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { useApiResource } from "@/components/admin/use-api-resource";
import { formatIst } from "@/components/operations/operations-ui";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fetchOperationsOverview } from "@/lib/api-client/operations";
import { ADMIN_AUTOMATIONS_PATH, ADMIN_OPERATIONS_PATH } from "@/lib/auth/paths";
import type { JobRun, JobStatus } from "@/types/operations";

function RunCard({ title, job }: { title: string; job: JobStatus }) {
  const history: JobRun[] = [
    ...(job.lastRun ? [job.lastRun] : []),
    ...(job.lastScheduledRun && job.lastScheduledRun.startedAt !== job.lastRun?.startedAt
      ? [job.lastScheduledRun]
      : []),
  ];

  return (
    <section className="ops-glass p-5">
      <h2 className="ops-h3">{title}</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-ops-secondary">Schedule information</dt>
          <dd>
            Configured schedule <span className="tabular-nums">{job.schedule}</span> ({job.timeZone}). This is the configured cron expression, not proof that it has run.
          </dd>
        </div>
        <div>
          <dt className="text-ops-secondary">Last execution</dt>
          <dd>
            {job.lastRun
              ? `${job.lastRun.outcome} · ${job.lastRun.trigger} · ${formatIst(job.lastRun.startedAt)}`
              : "No verified execution recorded"}
          </dd>
        </div>
        <div>
          <dt className="text-ops-secondary">Next execution</dt>
          <dd>Not available. LeadDesk does not calculate the next scheduled time.</dd>
        </div>
        <div>
          <dt className="text-ops-secondary">Last scheduled production run</dt>
          <dd>
            {job.lastScheduledRun
              ? `${job.lastScheduledRun.outcome} at ${formatIst(job.lastScheduledRun.startedAt)}`
              : "No verified scheduled production run"}
          </dd>
        </div>
      </dl>
      <h3 className="mt-5 text-base font-semibold">Execution history</h3>
      {history.length === 0 ? (
        <p className="mt-2 text-sm text-ops-secondary">No recorded runs are available from the operations API.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {history.map((run) => (
            <li key={`${run.job}-${run.startedAt}-${run.trigger}`}>
              {formatIst(run.startedAt)} · {run.trigger} · {run.outcome} · {run.detail}
            </li>
          ))}
        </ul>
      )}
      {job.lastRun?.outcome === "failed" && (
        <p className="mt-3 text-sm text-ops-danger">Failure details: {job.lastRun.detail}</p>
      )}
    </section>
  );
}

export function JobsDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useRegisterAdminRefresh(reload);
  const load = useCallback((signal: AbortSignal) => fetchOperationsOverview(signal), []);
  const { data, latestData, error, isLoading } = useApiResource(`jobs-${reloadKey}`, load);
  const overview = data ?? latestData;

  return (
    <div className="space-y-6">
      <div>
        <p className="ops-eyebrow">Automation</p>
        <h1 className="ops-h1 mt-2">Scheduled Jobs</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ops-secondary">
          Configured schedules are listed separately from executions that have actually been recorded.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <a href="#daily-summary" className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Daily Summary
        </a>
        <Link href={ADMIN_OPERATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Operations
        </Link>
        <Link href={ADMIN_AUTOMATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Automations
        </Link>
      </div>

      {error && !overview && (
        <Alert variant="error" title="Couldn't load scheduled jobs">
          <p>{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
        </Alert>
      )}
      {!overview && isLoading && <p className="text-sm text-ops-secondary">Loading recorded job status…</p>}

      {overview && (
        <div className="space-y-4">
          <h2 className="ops-h3">Scheduled job list</h2>
          <div id="daily-summary" className="scroll-mt-24">
            <RunCard title="Daily summary job" job={overview.automations["daily-summary"]} />
          </div>
          <RunCard title="Webhook delivery job" job={overview.automations["webhook-deliveries"]} />
        </div>
      )}
    </div>
  );
}
