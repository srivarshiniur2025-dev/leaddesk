"use client";

import { useState } from "react";
import { formatIst } from "@/components/operations/operations-ui";
import { Button } from "@/components/ui/button";
import { retryAllFailedWebhookJobs, retryWebhookJob } from "@/lib/api-client/operations";
import type { WebhookJob } from "@/types/webhook";

export function WebhookJobsPanel({
  jobs,
  failedCount,
  onChanged,
}: {
  jobs: WebhookJob[];
  failedCount: number;
  onChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function retryOne(id: string) {
    setBusyId(id);
    setError(null);
    setMessage(null);
    const result = await retryWebhookJob(id);
    setBusyId(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setMessage("Retry queued. Refresh in a moment to see whether it was delivered.");
    onChanged();
  }

  async function retryAll() {
    setBusyId("all");
    setError(null);
    setMessage(null);
    const result = await retryAllFailedWebhookJobs();
    setBusyId(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setMessage(
      result.data.requeued === 0
        ? "No failed jobs to retry."
        : `${result.data.requeued} failed ${result.data.requeued === 1 ? "job" : "jobs"} queued for a fresh set of attempts.`,
    );
    onChanged();
  }

  return (
    <section aria-labelledby="failed-webhooks" className="mt-10">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="failed-webhooks" className="text-lg font-semibold tracking-[-0.01em] text-ops-ink">
            Failed webhooks
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ops-secondary">
            Jobs that used all of their attempts. Retry only after the receiving system is fixed.
          </p>
        </div>
        {failedCount > 0 && (
          <Button variant="secondary" onClick={retryAll} isLoading={busyId === "all"} loadingText="Queueing…">
            Retry all failed ({failedCount})
          </Button>
        )}
      </div>

      {message && (
        <p role="status" className="mb-3 rounded-lg bg-ops-info-bg px-4 py-3 text-sm text-ops-info">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-ops-danger-bg px-4 py-3 text-sm text-ops-danger">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-ops-line bg-ops-surface shadow-[0_1px_2px_rgba(23,26,31,0.04)]">
        {jobs.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-ops-secondary">No failed webhook jobs are recorded.</p>
        ) : (
          <ul className="divide-y divide-ops-line">
            {jobs.map((job) => (
              <li key={job.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ops-ink">
                    {job.payload.name} · {job.payload.company}
                  </p>
                  <p className="mt-0.5 text-xs text-ops-secondary">
                    Event <span className="font-mono">{job.eventId}</span> ·{" "}
                    <span className="tabular-nums">
                      {job.attempts}/{job.maxAttempts}
                    </span>{" "}
                    attempts
                    {job.lastAttemptAt && (
                      <>
                        {" "}
                        · last tried <span className="tabular-nums">{formatIst(job.lastAttemptAt)}</span>
                      </>
                    )}
                  </p>
                  {job.lastError && <p className="mt-1 text-sm text-ops-danger">{job.lastError}</p>}
                </div>
                <Button
                  variant="secondary"
                  onClick={() => retryOne(job.id)}
                  isLoading={busyId === job.id}
                  loadingText="Queueing…"
                  disabled={busyId !== null}
                >
                  Retry
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {failedCount > jobs.length && (
        <p className="mt-2 text-xs text-ops-secondary">
          Showing the {jobs.length} most recent of {failedCount} failed jobs.
        </p>
      )}
    </section>
  );
}
