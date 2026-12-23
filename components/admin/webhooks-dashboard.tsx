"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRegisterAdminRefresh } from "@/components/admin/admin-refresh";
import { useApiResource } from "@/components/admin/use-api-resource";
import { formatIst } from "@/components/operations/operations-ui";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { fetchWebhookJobs, retryWebhookJob } from "@/lib/api-client/operations";
import { ADMIN_AUTOMATIONS_PATH, adminLeadPath } from "@/lib/auth/paths";
import type { WebhookJob, WebhookJobStatus } from "@/types/webhook";

const FILTERS: { label: string; status?: WebhookJobStatus }[] = [
  { label: "All events" },
  { label: "Pending events", status: "pending" },
  { label: "Delivered events", status: "delivered" },
  { label: "Failed events", status: "failed" },
];

export function WebhooksDashboard() {
  const [reloadKey, setReloadKey] = useState(0);
  const [status, setStatus] = useState<WebhookJobStatus | undefined>();
  const [openId, setOpenId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  useRegisterAdminRefresh(reload);

  const load = useCallback(
    (signal: AbortSignal) => fetchWebhookJobs({ status, limit: 100 }, signal),
    [status],
  );
  const { data, latestData, error, isLoading } = useApiResource(
    `webhooks-${status ?? "all"}-${reloadKey}`,
    load,
  );
  const result = data ?? latestData;

  async function retry(job: WebhookJob) {
    setBusyId(job.id);
    setRetryError(null);
    const response = await retryWebhookJob(job.id);
    setBusyId(null);
    if (!response.ok) {
      setRetryError(response.message);
      return;
    }
    reload();
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="ops-eyebrow">Automation</p>
        <h1 className="ops-h1 mt-2">Webhooks</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ops-secondary">
          Event history comes from the webhook outbox. Retry is available only for failed jobs.
        </p>
      </div>

      <Link href={ADMIN_AUTOMATIONS_PATH} className="inline-flex min-h-11 items-center text-sm font-medium text-ops-accent hover:underline">
        Back to Automations
      </Link>

      {result && (
        <dl className="grid gap-3 sm:grid-cols-4">
          {(["pending", "processing", "delivered", "failed"] as const).map((key) => (
            <div key={key} className="ops-glass p-4">
              <dt className="text-sm capitalize text-ops-secondary">{key}</dt>
              <dd className="ops-metric mt-1">{result.counts[key]}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setStatus(filter.status)}
            className={`inline-flex min-h-11 cursor-pointer items-center rounded-[10px] px-4 text-[13px] ${
              status === filter.status ? "ops-nav-active" : "border border-ops-line-subtle bg-ops-surface text-ops-secondary"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {retryError && <Alert variant="error" title="Retry failed">{retryError}</Alert>}
      {error && !result && (
        <Alert variant="error" title="Couldn't load webhook events">
          <p>{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
        </Alert>
      )}

      <section className="ops-glass overflow-hidden">
        <h2 className="ops-h3 border-b border-ops-line px-5 py-4">Webhook event history</h2>
        {!result && isLoading ? (
          <p className="px-5 py-8 text-sm text-ops-secondary">Loading events…</p>
        ) : !result || result.jobs.length === 0 ? (
          <p className="px-5 py-8 text-sm text-ops-secondary">No webhook events match this view.</p>
        ) : (
          <ul className="divide-y divide-ops-line">
            {result.jobs.map((job) => {
              const open = openId === job.id;
              return (
                <li key={job.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-ops-ink">{job.event}</p>
                      <p className="text-sm text-ops-secondary">
                        {job.status} · {job.attempts} attempts
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <Link href={adminLeadPath(job.leadId)} className="text-sm font-medium text-ops-accent hover:underline">
                        View Lead
                      </Link>
                      <button
                        type="button"
                        className="cursor-pointer text-sm font-medium text-ops-accent hover:underline"
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : job.id)}
                      >
                        View Event Details
                      </button>
                      {job.status === "failed" && (
                        <Button
                          variant="secondary"
                          isLoading={busyId === job.id}
                          loadingText="Retrying…"
                          onClick={() => retry(job)}
                        >
                          Retry Failed Event
                        </Button>
                      )}
                    </div>
                  </div>
                  {open && (
                    <dl className="mt-4 grid gap-3 rounded-xl bg-ops-alt p-4 text-sm sm:grid-cols-2">
                      <div><dt className="text-ops-secondary">Event ID</dt><dd className="break-all">{job.eventId}</dd></div>
                      <div><dt className="text-ops-secondary">Lead ID</dt><dd className="break-all">{job.leadId}</dd></div>
                      <div><dt className="text-ops-secondary">Event type</dt><dd>{job.event}</dd></div>
                      <div><dt className="text-ops-secondary">Delivery status</dt><dd>{job.status}</dd></div>
                      <div><dt className="text-ops-secondary">Attempt count</dt><dd>{job.attempts} of {job.maxAttempts}</dd></div>
                      <div><dt className="text-ops-secondary">Last error</dt><dd>{job.lastError ?? "None"}</dd></div>
                      <div><dt className="text-ops-secondary">Next retry time</dt><dd>{job.nextAttemptAt ? formatIst(job.nextAttemptAt) : "None"}</dd></div>
                      <div className="sm:col-span-2">
                        <dt className="text-ops-secondary">Payload</dt>
                        <dd>
                          <pre className="mt-2 overflow-x-auto rounded-lg bg-ops-input p-3 text-xs text-ops-ink">
                            {JSON.stringify(job.payload, null, 2)}
                          </pre>
                        </dd>
                      </div>
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
