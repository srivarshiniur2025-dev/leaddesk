"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { ExportCsvButton } from "@/components/admin/export-csv-button";
import { LeadFilters } from "@/components/admin/lead-filters";
import { LeadsTable } from "@/components/admin/leads-table";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { SummaryCards } from "@/components/admin/summary-cards";
import { useApiResource } from "@/components/admin/use-api-resource";
import { useDebouncedValue } from "@/components/admin/use-debounced-value";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ArrowPathIcon, InboxIcon, SpinnerIcon, XMarkIcon } from "@/components/ui/icons";
import { buildLeadListUrl, fetchLeads, updateLeadStatus } from "@/lib/api-client/admin-leads";
import { ADMIN_HOME_PATH, ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import { cn } from "@/lib/utils/cn";
import {
  DEFAULT_LEADS_PAGE_SIZE,
  leadListQuerySchema,
  type LeadListQuery,
} from "@/lib/validation/lead-query.schema";
import {
  LEAD_BUDGETS,
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  type LeadBudget,
  type LeadListItem,
  type LeadStatus,
} from "@/types/lead";

const SEARCH_DEBOUNCE_MS = 350;

interface Notice {
  variant: "success" | "error";
  message: string;
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}

function readBudget(value: string | null): LeadBudget | "" {
  return value && (LEAD_BUDGETS as readonly string[]).includes(value) ? (value as LeadBudget) : "";
}

function readStatus(value: string | null): LeadStatus | "" {
  return value && (LEAD_STATUSES as readonly string[]).includes(value) ? (value as LeadStatus) : "";
}

function buildLeadsQueryString({
  search,
  budget,
  status,
  page,
}: {
  search: string;
  budget: LeadBudget | "";
  status: LeadStatus | "";
  page: number;
}): string {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (budget) params.set("budget", budget);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

export function LeadsDashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlSearch = searchParams.get("search")?.trim() ?? "";
  const urlBudget = readBudget(searchParams.get("budget"));
  const urlStatus = readStatus(searchParams.get("status"));
  const urlPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [seenUrlSearch, setSeenUrlSearch] = useState(urlSearch);
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingStatuses, setPendingStatuses] = useState<Record<string, LeadStatus>>({});
  const [notice, setNotice] = useState<Notice | null>(null);

  if (urlSearch !== seenUrlSearch) {
    setSeenUrlSearch(urlSearch);
    setSearchInput(urlSearch);
  }

  const search = useDebouncedValue(searchInput.trim(), SEARCH_DEBOUNCE_MS);

  const replaceQuery = useCallback(
    (next: { search: string; budget: LeadBudget | ""; status: LeadStatus | ""; page: number }) => {
      const query = buildLeadsQueryString(next);
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router],
  );

  useEffect(() => {
    // Wait until debounce matches the input. A URL change resets the input
    // immediately, but the previous debounced search can still be stale.
    if (searchInput.trim() !== search) return;
    if (search !== urlSearch) {
      replaceQuery({ search, budget: urlBudget, status: urlStatus, page: 1 });
    }
  }, [search, searchInput, urlSearch, urlBudget, urlStatus, replaceQuery]);

  const query = useMemo<LeadListQuery>(() => {
    const parsed = leadListQuerySchema.safeParse({
      search: search || undefined,
      budget: urlBudget || undefined,
      status: urlStatus || undefined,
      page: String(urlPage),
      limit: String(DEFAULT_LEADS_PAGE_SIZE),
    });
    return parsed.success
      ? parsed.data
      : { page: 1, limit: DEFAULT_LEADS_PAGE_SIZE };
  }, [search, urlBudget, urlStatus, urlPage]);

  const load = useCallback((signal: AbortSignal) => fetchLeads(query, signal), [query]);
  const { data, latestData, error, isLoading } = useApiResource(
    `${buildLeadListUrl(query)}#${reloadKey}`,
    load,
  );
  const list = data ?? latestData;

  const [savedStatuses, setSavedStatuses] = useState<{
    forList: typeof latestData;
    statuses: Record<string, LeadStatus>;
  }>({ forList: latestData, statuses: {} });
  if (savedStatuses.forList !== latestData) {
    setSavedStatuses({ forList: latestData, statuses: {} });
  }
  const displayStatuses = { ...savedStatuses.statuses, ...pendingStatuses };

  useEffect(() => {
    if (data && urlPage > data.pagination.totalPages) {
      replaceQuery({
        search,
        budget: urlBudget,
        status: urlStatus,
        page: data.pagination.totalPages,
      });
    }
  }, [data, urlPage, search, urlBudget, urlStatus, replaceQuery]);

  const hasFilters = search !== "" || urlBudget !== "" || urlStatus !== "";
  const detailQuery = buildLeadsQueryString({
    search,
    budget: urlBudget,
    status: urlStatus,
    page: urlPage,
  });

  const reload = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);
  useRegisterAdminRefresh(reload);

  function clearFilters() {
    setSearchInput("");
    replaceQuery({ search: "", budget: "", status: "", page: 1 });
  }

  async function handleStatusChange(
    lead: Pick<LeadListItem, "id" | "name">,
    nextStatus: LeadStatus,
  ) {
    setNotice(null);
    setPendingStatuses((pending) => ({ ...pending, [lead.id]: nextStatus }));

    const result = await updateLeadStatus(lead.id, nextStatus);

    setPendingStatuses((pending) => withoutKey(pending, lead.id));

    if (!result.ok) {
      if (result.status === 401) {
        window.location.replace(ADMIN_LOGIN_PATH);
        return;
      }
      setNotice({ variant: "error", message: `Couldn't update ${lead.name}: ${result.message}` });
      return;
    }

    const label = LEAD_STATUS_LABELS[result.data.lead.status];
    setSavedStatuses((saved) => ({
      ...saved,
      statuses: { ...saved.statuses, [lead.id]: result.data.lead.status },
    }));
    setNotice({
      variant: "success",
      message: result.data.changed
        ? `${lead.name} is now marked as ${label}.`
        : `${lead.name} was already marked as ${label}.`,
    });
    reload();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ops-eyebrow">Workspace</p>
          <h1 className="ops-h1 mt-2 text-ops-ink">
            Manage & Grow Your <span className="ops-heading-gradient">Leads</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ops-secondary">
            Track every enquiry from your website and keep its status up to date.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={ADMIN_HOME_PATH}
            className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-3.5 text-sm font-semibold text-ops-ink hover:bg-ops-alt"
          >
            Overview
          </Link>
          <Button variant="secondary" onClick={reload} disabled={isLoading}>
            <ArrowPathIcon className={cn("size-4", isLoading && "motion-safe:animate-spin")} />
            Refresh
          </Button>
          <ExportCsvButton
            filters={{ search: query.search, budget: query.budget, status: query.status }}
            onStart={() => setNotice(null)}
            onExported={(filename) =>
              setNotice({
                variant: "success",
                message: hasFilters
                  ? `Downloaded ${filename} with every lead matching your filters.`
                  : `Downloaded ${filename} with all leads.`,
              })
            }
            onError={(message) => setNotice({ variant: "error", message })}
          />
        </div>
      </div>

      <section aria-label="Lead summary">
        <SummaryCards summary={list?.summary ?? null} />
      </section>

      <section
        aria-labelledby="leads-heading"
        className="ops-glass overflow-hidden"
      >
        <div className="space-y-4 border-b border-ops-line p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <h2 id="leads-heading" className="ops-h3 text-ops-ink">
              All leads
            </h2>
            {isLoading && list && (
              <span className="inline-flex items-center gap-1.5 text-sm text-ops-secondary">
                <SpinnerIcon className="size-4 motion-safe:animate-spin" />
                Updating…
              </span>
            )}
          </div>
          <LeadFilters
            search={searchInput}
            onSearchChange={(value) => {
              setSearchInput(value);
            }}
            budget={urlBudget}
            onBudgetChange={(value) => {
              replaceQuery({ search: searchInput.trim(), budget: value, status: urlStatus, page: 1 });
            }}
            status={urlStatus}
            onStatusChange={(value) => {
              replaceQuery({ search: searchInput.trim(), budget: urlBudget, status: value, page: 1 });
            }}
            onClear={clearFilters}
          />
        </div>

        <div role="status" aria-live="polite">
          {notice && (
            <div
              className={cn(
                "flex items-start justify-between gap-3 border-b px-4 py-3 text-sm",
                notice.variant === "success"
                  ? "border-ops-success/20 bg-ops-success-bg text-ops-success"
                  : "border-ops-danger/20 bg-ops-danger-bg text-ops-danger",
              )}
            >
              <p>{notice.message}</p>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                className="cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-ops-focus"
              >
                <XMarkIcon className="size-4" />
              </button>
            </div>
          )}
        </div>

        {error && !isLoading ? (
          <div className="p-6">
            <Alert variant="error" title="Couldn't load leads">
              <p>{error}</p>
              <Button variant="secondary" className="mt-3" onClick={reload}>
                Try again
              </Button>
            </Alert>
          </div>
        ) : !list ? (
          <TableSkeleton />
        ) : list.leads.length === 0 ? (
          <EmptyState hasFilters={hasFilters} onClearFilters={clearFilters} />
        ) : (
          <div
            aria-busy={isLoading}
            className={cn("transition-opacity duration-150", isLoading && "opacity-60")}
          >
            <LeadsTable
              leads={list.leads}
              pendingStatuses={displayStatuses}
              detailQuery={detailQuery}
              onStatusChange={handleStatusChange}
            />
          </div>
        )}

        {list && list.pagination.total > 0 && !(error && !isLoading) && (
          <PaginationControls
            pagination={list.pagination}
            onPageChange={(nextPage) =>
              replaceQuery({ search, budget: urlBudget, status: urlStatus, page: nextPage })
            }
            disabled={isLoading}
          />
        )}
      </section>
    </div>
  );
}

function EmptyState({
  hasFilters,
  onClearFilters,
}: {
  hasFilters: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-ops-alt text-ops-secondary">
        <InboxIcon className="size-6" />
      </span>
      {hasFilters ? (
        <>
          <h3 className="mt-4 text-sm font-semibold text-ops-ink">No leads match your filters</h3>
          <p className="mt-1 text-sm text-ops-secondary">Try a different search or clear the filters.</p>
          <Button variant="secondary" className="mt-4" onClick={onClearFilters}>
            Clear Filters
          </Button>
        </>
      ) : (
        <>
          <h3 className="mt-4 text-sm font-semibold text-ops-ink">No leads yet</h3>
          <p className="mt-1 max-w-sm text-sm text-ops-secondary">
            Leads appear here as soon as someone submits the{" "}
            <Link href="/" className="font-medium text-ops-accent hover:underline">
              enquiry form
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="divide-y divide-ops-line" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex items-center gap-6 px-4 py-4">
          <div className="h-9 flex-1 rounded bg-ops-alt motion-safe:animate-pulse" />
          <div className="hidden h-5 w-24 rounded bg-ops-alt motion-safe:animate-pulse sm:block" />
          <div className="hidden h-5 w-32 rounded bg-ops-alt motion-safe:animate-pulse md:block" />
          <div className="h-8 w-28 rounded bg-ops-alt motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}
