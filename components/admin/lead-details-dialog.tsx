"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/admin/status-badge";
import { StatusSelect } from "@/components/admin/status-select";
import { useApiResource } from "@/components/admin/use-api-resource";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { XMarkIcon } from "@/components/ui/icons";
import { fetchLead } from "@/lib/api-client/admin-leads";
import { formatDateTime, formatPhone } from "@/lib/utils/format";
import { LEAD_BUDGET_LABELS, type Lead, type LeadStatus } from "@/types/lead";

interface LeadDetailsDialogProps {
  /** The lead to show; null keeps the dialog closed. */
  leadId: string | null;
  /** Changes whenever lead data may have changed, so the details are reloaded. */
  reloadKey: number;
  pendingStatus?: LeadStatus;
  onStatusChange: (lead: Pick<Lead, "id" | "name">, status: LeadStatus) => void;
  onClose: () => void;
}

/**
 * A side panel built on the native <dialog> element, which traps focus,
 * closes on Escape and makes the rest of the page inert while open.
 */
export function LeadDetailsDialog({
  leadId,
  reloadKey,
  pendingStatus,
  onStatusChange,
  onClose,
}: LeadDetailsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [retryCount, setRetryCount] = useState(0);

  const load = useCallback(
    (signal: AbortSignal) => fetchLead(leadId ?? "", signal),
    [leadId],
  );
  const { data, latestData, error, isLoading } = useApiResource(
    leadId ? `${leadId}#${reloadKey}#${retryCount}` : null,
    load,
  );
  // While reloading the same lead (after a status change), keep showing it.
  const lead = data ?? (latestData?.id === leadId ? latestData : null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (leadId && !dialog.open) {
      dialog.showModal();
    } else if (!leadId && dialog.open) {
      dialog.close();
    }
  }, [leadId]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="lead-details-title"
      onClose={onClose}
      // Clicks on the dimmed backdrop land on the <dialog> itself; clicks inside the panel don't.
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          event.currentTarget.close();
        }
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl bg-ops-surface p-0 text-ops-ink shadow-[0_16px_40px_rgba(23,26,31,0.12)] backdrop:bg-ops-ink/30"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-ops-line px-6 py-5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ops-secondary">Lead details</p>
            <h2 id="lead-details-title" className="mt-0.5 truncate text-lg font-semibold tracking-[-0.01em]">
              {lead?.name ?? "Loading…"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close lead details"
            className="-mr-2 cursor-pointer rounded-lg p-2 text-ops-secondary transition-colors duration-150 hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-accent"
          >
            <XMarkIcon className="size-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6" aria-busy={isLoading}>
          {error && !lead ? (
            <Alert variant="error" title="Couldn't load this lead">
              <p>{error}</p>
              <Button
                variant="secondary"
                className="mt-3"
                onClick={() => setRetryCount((count) => count + 1)}
              >
                Try again
              </Button>
            </Alert>
          ) : lead ? (
            <LeadDetails
              lead={lead}
              pendingStatus={pendingStatus}
              onStatusChange={(status) => onStatusChange(lead, status)}
            />
          ) : (
            <DetailsSkeleton />
          )}
        </div>
      </div>
    </dialog>
  );
}

function LeadDetails({
  lead,
  pendingStatus,
  onStatusChange,
}: {
  lead: Lead;
  pendingStatus?: LeadStatus;
  onStatusChange: (status: LeadStatus) => void;
}) {
  // Stored oldest first; shown newest first so the current status is on top.
  const history = [...lead.statusHistory].reverse();

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-ops-line bg-ops-alt p-4">
        <div>
          <p className="text-sm font-medium text-ops-secondary">Current status</p>
          <StatusBadge status={lead.status} className="mt-1.5" />
        </div>
        <div className="w-44">
          <label htmlFor="lead-details-status" className="block text-sm font-medium text-ops-ink">
            Change status
          </label>
          <div className="mt-1.5">
            <StatusSelect
              id="lead-details-status"
              value={pendingStatus ?? lead.status}
              onChange={onStatusChange}
              disabled={pendingStatus !== undefined}
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="lead-contact-heading">
        <h3 id="lead-contact-heading" className="text-sm font-semibold text-ops-ink">
          Contact
        </h3>
        <dl className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <Detail label="Name">{lead.name}</Detail>
          <Detail label="Email">
            <a href={`mailto:${lead.email}`} className="break-all text-ops-accent hover:underline">
              {lead.email}
            </a>
          </Detail>
          <Detail label="Phone">
            <a href={`tel:+91${lead.phone}`} className="text-ops-accent tabular-nums hover:underline">
              {formatPhone(lead.phone)}
            </a>
          </Detail>
          <Detail label="Company">{lead.company}</Detail>
          <Detail label="Budget">{LEAD_BUDGET_LABELS[lead.budget]}</Detail>
        </dl>
      </section>

      <section aria-labelledby="lead-message-heading">
        <h3 id="lead-message-heading" className="text-sm font-semibold text-ops-ink">
          Message
        </h3>
        <p className="mt-3 rounded-xl border border-ops-line p-4 text-sm leading-6 break-words whitespace-pre-wrap text-ops-ink">
          {lead.message}
        </p>
      </section>

      <section aria-labelledby="lead-dates-heading">
        <h3 id="lead-dates-heading" className="text-sm font-semibold text-ops-ink">
          Timestamps
        </h3>
        <dl className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <Detail label="Received">
            <time dateTime={lead.createdAt}>{formatDateTime(lead.createdAt)}</time>
          </Detail>
          <Detail label="Last updated">
            <time dateTime={lead.updatedAt}>{formatDateTime(lead.updatedAt)}</time>
          </Detail>
        </dl>
      </section>

      <section aria-labelledby="lead-history-heading">
        <h3 id="lead-history-heading" className="text-sm font-semibold text-ops-ink">
          Status history
        </h3>
        <ol className="mt-4 space-y-5 border-l border-ops-line pl-6">
          {history.map((change, index) => {
            const isCreation = index === history.length - 1;
            return (
              <li key={`${change.changedAt}-${change.status}`} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-[1.8rem] size-2.5 rounded-full border-2 border-ops-surface bg-ops-muted ring-1 ring-ops-line"
                />
                <div className="flex flex-wrap items-center gap-2 text-sm text-ops-ink">
                  <span>{isCreation ? "Created as" : "Changed to"}</span>
                  <StatusBadge status={change.status} />
                  {index === 0 && (
                    <span className="text-xs font-medium text-ops-secondary">(current)</span>
                  )}
                </div>
                <time dateTime={change.changedAt} className="mt-1 block text-xs text-ops-secondary">
                  {formatDateTime(change.changedAt)}
                </time>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium tracking-wide text-ops-secondary uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-ops-ink">{children}</dd>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="h-20 rounded-xl bg-ops-alt motion-safe:animate-pulse" />
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-10 rounded bg-ops-alt motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="h-28 rounded-xl bg-ops-alt motion-safe:animate-pulse" />
    </div>
  );
}
