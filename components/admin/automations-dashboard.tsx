"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { useApiResource } from "@/components/admin/use-api-resource";
import { formatIst } from "@/components/operations/operations-ui";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fetchOperationsOverview } from "@/lib/api-client/operations";
import { ADMIN_JOBS_PATH, ADMIN_OPERATIONS_PATH, ADMIN_WEBHOOKS_PATH } from "@/lib/auth/paths";

export function AutomationsDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useRegisterAdminRefresh(reload);
  const load = useCallback((signal: AbortSignal) => fetchOperationsOverview(signal), []);
  const { data, latestData, error, isLoading } = useApiResource(`automations-${reloadKey}`, load);
  const overview = data ?? latestData;

  return (
    <div className="space-y-6">
      <div>
        <p className="ops-eyebrow">Automation</p>
        <h1 className="ops-h1 mt-2">Automations</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ops-secondary">
          These workflows are the ones LeadDesk actually implements. Status is taken from recorded runs and the webhook outbox.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href={ADMIN_WEBHOOKS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">View Webhooks</Link>
        <Link href={ADMIN_JOBS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">View Scheduled Jobs</Link>
        <Link href={ADMIN_OPERATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">View Operations</Link>
      </div>

      {error && !overview && (
        <Alert variant="error" title="Couldn't load automations">
          <p>{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
        </Alert>
      )}

      {!overview && isLoading && <p className="text-sm text-ops-secondary">Loading recorded automation status…</p>}

      {overview && (
        <>
          <section className="ops-glass p-5">
            <h2 className="ops-h3">Automation overview</h2>
            <p className="mt-2 text-sm text-ops-secondary">
              Two workflows are configured: the qualified-lead webhook and the daily lead summary.
            </p>
          </section>

          <section className="ops-glass p-5">
            <h2 className="ops-h3">Qualified lead webhook workflow</h2>
            <p className="mt-2 text-sm leading-6 text-ops-secondary">
              When a lead changes to qualified, LeadDesk queues a <code>lead.qualified</code> event. Delivery is retried by the webhook job runner.
            </p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-ops-secondary">Destination</dt>
                <dd>{overview.webhooks.configured ? "Configured" : "Not configured"}</dd>
              </div>
              <div>
                <dt className="text-sm text-ops-secondary">Failed events</dt>
                <dd className="tabular-nums">{overview.webhooks.counts.failed}</dd>
              </div>
            </dl>
          </section>

          <section className="ops-glass p-5">
            <h2 className="ops-h3">Daily summary workflow</h2>
            <p className="mt-2 text-sm leading-6 text-ops-secondary">
              The daily summary is scheduled for 18:30 Asia/Kolkata. It is written to application logs. Email delivery is not configured.
            </p>
          </section>

          <section className="ops-glass p-5">
            <h2 className="ops-h3">Automation execution status</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-ops-secondary">Last execution</dt>
                <dd>
                  {overview.automations["daily-summary"].lastRun
                    ? `${overview.automations["daily-summary"].lastRun.outcome} at ${formatIst(overview.automations["daily-summary"].lastRun.startedAt)}`
                    : "No daily summary run recorded"}
                </dd>
              </div>
              <div>
                <dt className="text-ops-secondary">Failure information</dt>
                <dd>
                  {overview.automations["daily-summary"].lastRun?.outcome === "failed"
                    ? overview.automations["daily-summary"].lastRun.detail
                    : overview.webhooks.recentFailed[0]?.lastError ?? "No current failure recorded"}
                </dd>
              </div>
            </dl>
          </section>
        </>
      )}
    </div>
  );
}
