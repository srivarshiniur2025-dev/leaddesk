import { fetchLeads } from "@/lib/api-client/admin-leads";
import {
  LEAD_BUDGET_LABELS,
  LEAD_BUDGETS,
  LEAD_SOURCE_LABELS,
  LEAD_SOURCES,
  type LeadListItem,
} from "@/types/lead";

const TREND_PAGE_SIZE = 50;
const TREND_PAGE_LIMIT = 10;

export interface LeadChartData {
  leads: LeadListItem[];
  trends: { label: string; value: number }[];
  sources: { label: string; value: number }[];
  budgets: { label: string; value: number }[];
  sparkline: number[];
  sampleSize: number;
  complete: boolean;
  totalMatching: number;
}

export async function loadLeadChartData(signal: AbortSignal) {
  const first = await fetchLeads({ page: 1, limit: TREND_PAGE_SIZE }, signal);
  if (!first.ok) return first;

  const collected: LeadListItem[] = [...first.data.leads];
  const pagesToLoad = Math.min(first.data.pagination.totalPages, TREND_PAGE_LIMIT);
  for (let page = 2; page <= pagesToLoad; page += 1) {
    const next = await fetchLeads({ page, limit: TREND_PAGE_SIZE }, signal);
    if (!next.ok) return next;
    collected.push(...next.data.leads);
  }

  const budgetResults = await Promise.all(
    LEAD_BUDGETS.map((budget) => fetchLeads({ budget, page: 1, limit: 1 }, signal)),
  );
  const failedBudget = budgetResults.find((result) => !result.ok);
  if (failedBudget && !failedBudget.ok) return failedBudget;

  const byDay = new Map<string, number>();
  const bySource = Object.fromEntries(LEAD_SOURCES.map((source) => [source, 0])) as Record<
    (typeof LEAD_SOURCES)[number],
    number
  >;

  for (const lead of collected) {
    const day = lead.createdAt.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
    bySource[lead.source] += 1;
  }

  const trends = [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([label, value]) => ({ label, value }));

  return {
    ok: true as const,
    data: {
      leads: collected,
      trends,
      sources: LEAD_SOURCES.map((source) => ({
        label: LEAD_SOURCE_LABELS[source],
        value: bySource[source],
      })).filter((row) => row.value > 0),
      budgets: LEAD_BUDGETS.map((budget, index) => ({
        label: LEAD_BUDGET_LABELS[budget],
        value: budgetResults[index].ok ? budgetResults[index].data.pagination.total : 0,
      })),
      sparkline: trends.slice(-12).map((row) => row.value),
      sampleSize: collected.length,
      complete: first.data.pagination.totalPages <= TREND_PAGE_LIMIT,
      totalMatching: first.data.pagination.total,
    } satisfies LeadChartData,
  };
}
