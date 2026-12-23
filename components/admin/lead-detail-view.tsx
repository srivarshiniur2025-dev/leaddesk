"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { StatusBadge } from "@/components/admin/status-badge";
import { StatusSelect } from "@/components/admin/status-select";
import { useApiResource } from "@/components/admin/use-api-resource";
import { GlassCube } from "@/components/ui/ambient-background";
import { Alert } from "@/components/ui/alert";
import { fetchLead, updateLeadStatus } from "@/lib/api-client/admin-leads";
import { ADMIN_HOME_PATH, ADMIN_LEADS_PATH, ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import { formatDateTime, formatPhone } from "@/lib/utils/format";
import { LEAD_BUDGET_LABELS, LEAD_STATUS_LABELS, type LeadStatus } from "@/types/lead";

export function LeadDetailView({
  leadId,
  backQuery,
}: {
  leadId: string;
  backQuery: string;
}) {
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useRegisterAdminRefresh(reload);

  const load = useCallback((signal: AbortSignal) => fetchLead(leadId, signal), [leadId]);
  const { data, latestData, error, isLoading } = useApiResource(`${leadId}#${reloadKey}`, load);
  const lead = data ?? (latestData?.id === leadId ? latestData : null);
  const leadsHref = backQuery ? `${ADMIN_LEADS_PATH}?${backQuery}` : ADMIN_LEADS_PATH;

  async function handleStatusChange(status: LeadStatus) {
    if (!lead) return;
    setPending(true);
    setNotice(null);
    setErrorMessage(null);
    const result = await updateLeadStatus(lead.id, status);
    setPending(false);
    if (!result.ok) {
      if (result.status === 401) {
        window.location.replace(ADMIN_LOGIN_PATH);
        return;
      }
      setErrorMessage(result.message);
      return;
    }
    setNotice(
      result.data.changed
        ? `Status updated to ${LEAD_STATUS_LABELS[result.data.lead.status]}.`
        : `This lead was already marked as ${LEAD_STATUS_LABELS[result.data.lead.status]}.`,
    );
    reload();
  }

  if (error && !lead) {
    return (
      <div className="space-y-4">
        <Alert variant="error" title="Couldn't load this lead">
          <p>{error}</p>
        </Alert>
        <div className="flex flex-wrap gap-3">
          <Link href={leadsHref} className="text-sm font-medium text-ops-accent hover:underline">
            Back to Leads
          </Link>
          <Link href={ADMIN_HOME_PATH} className="text-sm font-medium text-ops-accent hover:underline">
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  if (!lead) {
    return <p className="text-sm text-ops-secondary">{isLoading ? "Loading lead…" : "Lead unavailable."}</p>;
  }

  const history = [...lead.statusHistory].reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Link href={leadsHref} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          Back to Leads
        </Link>
        <Link href={ADMIN_HOME_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          Back to Overview
        </Link>
      </div>

      <div className="ops-glass p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="flex size-14 items-center justify-center rounded-full bg-[image:var(--gradient-primary)] text-lg font-semibold text-white shadow-[0_0_24px_rgb(139_92_246_/_0.45)]"
            >
              {lead.name
                .split(" ")
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase()}
            </span>
            <div>
              <h1 className="ops-h1 text-ops-ink">{lead.name}</h1>
              <p className="mt-1 text-sm text-ops-secondary">
                {lead.company} · {LEAD_BUDGET_LABELS[lead.budget]}
              </p>
              <div className="mt-2">
                <StatusBadge status={lead.status} />
              </div>
            </div>
          </div>
          <GlassCube compact className="hidden lg:block" />
          <div className="w-48">
            <label htmlFor="lead-status" className="block text-sm font-medium text-ops-ink">
              Update Status
            </label>
            <div className="mt-1.5">
              <StatusSelect
                id="lead-status"
                value={lead.status}
                onChange={handleStatusChange}
                disabled={pending}
              />
            </div>
          </div>
        </div>
        {notice && <p role="status" className="mt-4 text-sm text-ops-success">{notice}</p>}
        {errorMessage && <p role="alert" className="mt-4 text-sm text-ops-danger">{errorMessage}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="ops-glass p-5">
          <h2 className="ops-h3">Contact information</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Detail label="Email">
              <a href={`mailto:${lead.email}`} className="break-all text-ops-link hover:underline">{lead.email}</a>
            </Detail>
            <Detail label="Phone">
              <a href={`tel:+91${lead.phone}`} className="tabular-nums text-ops-link hover:underline">{formatPhone(lead.phone)}</a>
            </Detail>
          </dl>
        </section>
        <section className="ops-glass p-5">
          <h2 className="ops-h3">Company information</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Detail label="Company">{lead.company}</Detail>
            <Detail label="Budget">{LEAD_BUDGET_LABELS[lead.budget]}</Detail>
          </dl>
        </section>
        <section className="ops-glass p-5">
          <h2 className="ops-h3">Timestamps</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Detail label="Created">
              <time dateTime={lead.createdAt}>{formatDateTime(lead.createdAt)}</time>
            </Detail>
            <Detail label="Updated">
              <time dateTime={lead.updatedAt}>{formatDateTime(lead.updatedAt)}</time>
            </Detail>
          </dl>
        </section>
      </div>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Original enquiry message</h2>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-ops-ink">{lead.message}</p>
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Status history timeline</h2>
        <ol className="mt-4 space-y-5 border-l-2 border-[#8f43e3]/40 pl-8">
          {history.map((change, index) => (
            <li key={`${change.changedAt}-${change.status}`} className="relative">
              <span aria-hidden="true" className="absolute top-0 -left-[2.7rem] size-7 rounded-full bg-[#8f43e3]/25 ring-1 ring-[#8f43e3]/40" />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{index === history.length - 1 ? "Created as" : "Changed to"}</span>
                <StatusBadge status={change.status} />
              </div>
              <time dateTime={change.changedAt} className="mt-1 block text-xs text-ops-secondary">
                {formatDateTime(change.changedAt)}
              </time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ops-secondary">{label}</dt>
      <dd className="mt-1 text-ops-ink">{children}</dd>
    </div>
  );
}
