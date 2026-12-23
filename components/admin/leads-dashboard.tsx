"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ExportCsvButton } from "@/components/admin/export-csv-button";
import { LeadDetailsDialog } from "@/components/admin/lead-details-dialog";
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
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import { cn } from "@/lib/utils/cn";
import { DEFAULT_LEADS_PAGE_SIZE, type LeadListQuery } from "@/lib/validation/lead-query.schema";
import {
  LEAD_STATUS_LABELS,
  type LeadBudget,
  type LeadListItem,
  type LeadStatus,
} from "@/types/lead";

// Long enough to skip requests for every keystroke, short enough to feel instant.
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

export function LeadsDashboard() {
  const [searchInput, setSearchInput] = useState("");
  const [budget, setBudget] = useState<LeadBudget | "">("");
  const [status, setStatus] = useState<LeadStatus | "">("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [pendingStatuses, setPendingStatuses] = useState<Record<string, LeadStatus>>({});
  const [notice, setNotice] = useState<Notice | null>(null);

  const search = useDebouncedValue(searchInput.trim(), SEARCH_DEBOUNCE_MS);

  // The page number remembers which search it belongs to, so a new search
  // starts on page 1 without an extra request for the old search's page 1.
  const [pageState, setPageState] = useState({ page: 1, search: "" });
  const page = pageState.search === search ? pageState.page : 1;
  const goToPage = (nextPage: number) => setPageState({ page: nextPage, search });

  const query = useMemo<LeadListQuery>(
    () => ({
      search: search || undefined,
      budget: budget || undefined,
      status: status || undefined,
      page,
      limit: DEFAULT_LEADS_PAGE_SIZE,
    }),
    [search, budget, status, page],
  );
  const load = useCallback(
    (signal: AbortSignal) => fetchLeads(query, signal),
    [query],
  );
  const { data, latestData, error, isLoading } = useApiResource(
    `${buildLeadListUrl(query)}#${reloadKey}`,
    load,
  );
  // Keep the previous results on screen (dimmed) while the next ones load.
  const list = data ?? latestData;

  // Statuses confirmed by the API but not yet reflected in a reloaded list.
  // They're dropped as soon as fresh list data arrives.
  const [savedStatuses, setSavedStatuses] = useState<{
    forList: typeof latestData;
    statuses: Record<string, LeadStatus>;
  }>({ forList: latestData, statuses: {} });
  if (savedStatuses.forList !== latestData) {
    setSavedStatuses({ forList: latestData, statuses: {} });
  }
  const displayStatuses = { ...savedStatuses.statuses, ...pendingStatuses };

  // A status change can empty the last page (e.g. while filtering by status).
  if (data && page > data.pagination.totalPages) {
    goToPage(data.pagination.totalPages);
  }

  const hasFilters = search !== "" || budget !== "" || status !== "";

  function reload() {
    setReloadKey((key) => key + 1);
  }

  function clearFilters() {
    setSearchInput("");
    setBudget("");
    setStatus("");
    setPageState({ page: 1, search: "" });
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
    // Counts, filters and ordering may all have changed, so ask the server again.
    reload();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ops-muted">Workspace / Leads</p>
          <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ops-ink">Leads</h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ops-secondary">
            Track every enquiry from your website and keep its status up to date.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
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
        className="rounded-xl border border-ops-line bg-ops-surface shadow-[0_1px_2px_rgba(23,26,31,0.04)]"
      >
        <div className="space-y-4 border-b border-ops-line p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <h2 id="leads-heading" className="text-lg font-semibold tracking-[-0.01em] text-ops-ink">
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
            onSearchChange={setSearchInput}
            budget={budget}
            onBudgetChange={(value) => {
              setBudget(value);
              goToPage(1);
            }}
            status={status}
            onStatusChange={(value) => {
              setStatus(value);
              goToPage(1);
            }}
            onClear={clearFilters}
          />
        </div>

        {/* Announces outcomes to screen readers; always mounted so changes are read out. */}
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
                className="cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-ops-accent"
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
              onStatusChange={handleStatusChange}
              onView={setSelectedLeadId}
            />
          </div>
        )}

        {list && list.pagination.total > 0 && !(error && !isLoading) && (
          <PaginationControls
            pagination={list.pagination}
            onPageChange={goToPage}
            disabled={isLoading}
          />
        )}
      </section>

      <LeadDetailsDialog
        leadId={selectedLeadId}
        reloadKey={reloadKey}
        pendingStatus={selectedLeadId ? pendingStatuses[selectedLeadId] : undefined}
        onStatusChange={handleStatusChange}
        onClose={() => setSelectedLeadId(null)}
      />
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
            Clear filters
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
