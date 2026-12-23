"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { AreaChart, DonutChart } from "@/components/admin/charts";
import { loadLeadChartData } from "@/components/admin/lead-chart-data";
import { StatusBadge } from "@/components/admin/status-badge";
import { SummaryCards } from "@/components/admin/summary-cards";
import { useApiResource } from "@/components/admin/use-api-resource";
import { GlassCube } from "@/components/ui/ambient-background";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fetchLeads } from "@/lib/api-client/admin-leads";
import { fetchOperationsOverview } from "@/lib/api-client/operations";
import {
  ADMIN_ANALYTICS_PATH,
  ADMIN_AUTOMATIONS_PATH,
  ADMIN_LEADS_PATH,
  ADMIN_OPERATIONS_PATH,
  adminLeadPath,
} from "@/lib/auth/paths";
import { formatDate } from "@/lib/utils/format";
import { LEAD_BUDGET_LABELS, LEAD_STATUS_LABELS, LEAD_STATUSES } from "@/types/lead";

async function loadOverview(signal: AbortSignal) {
  const [leads, operations, charts] = await Promise.all([
    fetchLeads({ page: 1, limit: 5 }, signal),
    fetchOperationsOverview(signal),
    loadLeadChartData(signal),
  ]);

  if (!leads.ok) return leads;
  if (!operations.ok) return operations;
  if (!charts.ok) return charts;

  return {
    ok: true as const,
    data: {
      leads: leads.data,
      operations: operations.data,
      charts: charts.data,
    },
  };
}

export function OverviewDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useRegisterAdminRefresh(reload);

  const load = useCallback((signal: AbortSignal) => loadOverview(signal), []);
  const { data, latestData, error, isLoading } = useApiResource(`overview-${reloadKey}`, load);
  const overview = data ?? latestData;

  return (
    <div className="space-y-6">
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="ops-eyebrow">Workspace</p>
          <h1 className="ops-h1 mt-2 text-ops-ink">
            Your LeadDesk for <span className="ops-heading-gradient">Growth</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ops-secondary">
            Track leads, manage opportunities, and turn enquiries into business.
          </p>
        </div>
        <GlassCube compact className="hidden lg:block" />
      </div>

      {error && !overview && (
        <Alert variant="error" title="Couldn't load the overview">
          <p>{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>
            Try again
          </Button>
        </Alert>
      )}

      <SummaryCards
        summary={overview?.leads.summary ?? null}
        sparkline={overview?.charts.sparkline}
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <AreaChart title="Lead trends" rows={overview?.charts.trends ?? []} loading={!overview} />
        <DonutChart
          title="Lead status"
          loading={!overview}
          rows={LEAD_STATUSES.map((status) => ({
            label: LEAD_STATUS_LABELS[status],
            value: overview?.leads.summary.byStatus[status] ?? 0,
          }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DonutChart title="Leads by source" rows={overview?.charts.sources ?? []} loading={!overview} />
        <DonutChart title="Budget distribution" rows={overview?.charts.budgets ?? []} loading={!overview} />
      </div>

      <section className="ops-glass overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ops-line px-5 py-4">
          <div>
            <h2 className="ops-h3">Recent leads</h2>
            <p className="text-sm text-ops-secondary">Latest enquiries from your channels</p>
          </div>
          <Link href={ADMIN_LEADS_PATH} className="text-sm font-medium text-ops-link hover:underline">
            View All Leads
          </Link>
        </div>
        {!overview ? (
          <p className="px-5 py-8 text-sm text-ops-secondary">{isLoading ? "Loading leads…" : "No lead data yet."}</p>
        ) : overview.leads.leads.length === 0 ? (
          <p className="px-5 py-8 text-sm text-ops-secondary">No leads have been submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <caption className="sr-only">Recent leads</caption>
              <thead>
                <tr className="ops-table-header text-left text-xs uppercase tracking-wide text-ops-secondary">
                  <th className="px-5 py-3 font-medium">Lead name</th>
                  <th className="px-5 py-3 font-medium">Company</th>
                  <th className="px-5 py-3 font-medium">Budget</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Received on</th>
                  <th className="px-5 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ops-line">
                {overview.leads.leads.map((lead) => (
                  <tr key={lead.id} className="ops-row-hover transition-colors duration-200">
                    <td className="px-5 py-4">
                      <p className="font-medium text-ops-ink">{lead.name}</p>
                      <p className="text-ops-secondary">{lead.email}</p>
                    </td>
                    <td className="px-5 py-4 text-ops-ink">{lead.company}</td>
                    <td className="px-5 py-4 text-ops-ink">{LEAD_BUDGET_LABELS[lead.budget]}</td>
                    <td className="px-5 py-4">
                      <StatusBadge status={lead.status} />
                    </td>
                    <td className="px-5 py-4 text-ops-secondary">{formatDate(lead.createdAt)}</td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        href={adminLeadPath(lead.id)}
                        className="text-sm font-medium text-ops-link hover:underline"
                      >
                        View Lead Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Automation status overview</h2>
        {overview ? (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ops-secondary">Daily summary</dt>
              <dd className="mt-1 text-sm text-ops-ink">
                {overview.operations.automations["daily-summary"].lastRun
                  ? `Last recorded run ${overview.operations.automations["daily-summary"].lastRun.outcome}`
                  : "No verified run yet"}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ops-secondary">Qualified lead webhook</dt>
              <dd className="mt-1 text-sm text-ops-ink">
                {overview.operations.webhooks.configured ? "Destination configured" : "Destination not configured"}
                {" · "}
                {overview.operations.webhooks.counts.failed} failed
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm text-ops-secondary">Loading automation status…</p>
        )}
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Quick actions</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href={ADMIN_LEADS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
            View All Leads
          </Link>
          <Link href={ADMIN_ANALYTICS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
            View Analytics
          </Link>
          <Link href={ADMIN_AUTOMATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
            Manage Automations
          </Link>
          <Link href={ADMIN_OPERATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
            View Operations
          </Link>
        </div>
      </section>
    </div>
  );
}
