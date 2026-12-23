"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { AreaChart, DonutChart } from "@/components/admin/charts";
import { loadLeadChartData } from "@/components/admin/lead-chart-data";
import { SummaryCards } from "@/components/admin/summary-cards";
import { useApiResource } from "@/components/admin/use-api-resource";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fetchLeads } from "@/lib/api-client/admin-leads";
import { ADMIN_HOME_PATH, ADMIN_LEADS_PATH } from "@/lib/auth/paths";
import { LEAD_STATUS_LABELS, LEAD_STATUSES } from "@/types/lead";

async function loadAnalytics(signal: AbortSignal) {
  const [first, charts] = await Promise.all([
    fetchLeads({ page: 1, limit: 1 }, signal),
    loadLeadChartData(signal),
  ]);
  if (!first.ok) return first;
  if (!charts.ok) return charts;
  return {
    ok: true as const,
    data: {
      summary: first.data.summary,
      charts: charts.data,
    },
  };
}

export function AnalyticsDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useRegisterAdminRefresh(reload);
  const load = useCallback((signal: AbortSignal) => loadAnalytics(signal), []);
  const { data, latestData, error, isLoading } = useApiResource(`analytics-${reloadKey}`, load);
  const analytics = data ?? latestData;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ops-eyebrow">Workspace</p>
          <h1 className="ops-h1 mt-2">
            Lead <span className="ops-heading-gradient">analytics</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ops-secondary">
            Counts come from the leads stored in the database. The leads API does not support date-range filters, so this page shows the full recorded set.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={ADMIN_HOME_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
            Overview
          </Link>
          <Link href={ADMIN_LEADS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
            View All Leads
          </Link>
        </div>
      </div>

      {error && !analytics && (
        <Alert variant="error" title="Couldn't load analytics">
          <p>{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
        </Alert>
      )}

      <SummaryCards summary={analytics?.summary ?? null} sparkline={analytics?.charts.sparkline} />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <AreaChart title="Lead trends" rows={analytics?.charts.trends ?? []} loading={!analytics} />
        <DonutChart
          title="Status distribution"
          loading={!analytics}
          rows={LEAD_STATUSES.map((status) => ({
            label: LEAD_STATUS_LABELS[status],
            value: analytics?.summary.byStatus[status] ?? 0,
          }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DonutChart title="Leads by source" rows={analytics?.charts.sources ?? []} loading={!analytics} />
        <DonutChart title="Budget distribution" rows={analytics?.charts.budgets ?? []} loading={!analytics} />
      </div>

      <p className="text-sm text-ops-secondary">
        {analytics
          ? analytics.charts.complete
            ? `Trend and source counts use the created date and source of all ${analytics.charts.sampleSize} stored leads.`
            : `Trend and source counts use the newest ${analytics.charts.sampleSize} of ${analytics.charts.totalMatching} stored leads.`
          : isLoading
            ? "Loading lead history…"
            : "Lead history is unavailable."}
      </p>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Summary</h2>
        <p className="mt-2 text-sm leading-6 text-ops-secondary">
          {analytics
            ? `${analytics.summary.total} leads are stored. ${analytics.summary.byStatus.qualified} are qualified and ${analytics.summary.byStatus.new} are still new.`
            : "Summary figures appear after the lead records load."}
        </p>
      </section>
    </div>
  );
}
