import { requestJson, type ApiDataResult } from "@/lib/api-client/request";
import type { HealthCheckReport, OperationsOverview, ReadinessState } from "@/types/operations";
import type { WebhookJob, WebhookJobCounts, WebhookJobStatus } from "@/types/webhook";

export const OPERATIONS_ENDPOINT = "/api/operations";

function messageForStatus(status: number): string {
  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 404) {
    return "That item could not be found. Refresh the page and try again.";
  }
  if (status >= 500) {
    return "Something went wrong on our side. Please try again.";
  }
  return "The request could not be completed. Please try again.";
}

export function fetchOperationsOverview(signal?: AbortSignal): Promise<ApiDataResult<OperationsOverview>> {
  return requestJson<OperationsOverview>(OPERATIONS_ENDPOINT, { signal, messageForStatus });
}

/** Runs the read-only health checks. They can take a while if a dependency is timing out. */
export function runOperationsHealthCheck(): Promise<ApiDataResult<HealthCheckReport>> {
  return requestJson<HealthCheckReport>(`${OPERATIONS_ENDPOINT}/health-check`, {
    method: "POST",
    messageForStatus,
  });
}

export function recordReadiness(
  itemId: string,
  state: ReadinessState,
  note: string,
): Promise<ApiDataResult<unknown>> {
  return requestJson(`${OPERATIONS_ENDPOINT}/readiness/${encodeURIComponent(itemId)}`, {
    method: "PUT",
    body: note.trim() ? { state, note } : { state },
    messageForStatus,
  });
}

export function fetchWebhookJobs(
  options: { status?: WebhookJobStatus; limit?: number } = {},
  signal?: AbortSignal,
): Promise<ApiDataResult<{ jobs: WebhookJob[]; counts: WebhookJobCounts }>> {
  const params = new URLSearchParams();
  if (options.status) params.set("status", options.status);
  params.set("limit", String(options.limit ?? 100));
  return requestJson<{ jobs: WebhookJob[]; counts: WebhookJobCounts }>(
    `/api/webhook-jobs?${params.toString()}`,
    { signal, messageForStatus },
  );
}

export function retryWebhookJob(id: string): Promise<ApiDataResult<{ job: WebhookJob }>> {
  return requestJson<{ job: WebhookJob }>(`/api/webhook-jobs/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    messageForStatus,
  });
}

export function retryAllFailedWebhookJobs(): Promise<ApiDataResult<{ requeued: number }>> {
  return requestJson<{ requeued: number }>("/api/webhook-jobs/retry-failed", {
    method: "POST",
    messageForStatus,
  });
}
