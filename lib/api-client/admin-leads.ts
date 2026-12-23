import {
  requestFile,
  requestJson,
  type ApiDataResult,
  type DownloadedFile,
} from "@/lib/api-client/request";
import type { LeadExportQuery, LeadListQuery } from "@/lib/validation/lead-query.schema";
import type {
  Lead,
  LeadListResponse,
  LeadStatus,
  LeadStatusUpdateResponse,
} from "@/types/lead";

export const ADMIN_LEADS_ENDPOINT = "/api/leads";
export const ADMIN_LEADS_EXPORT_ENDPOINT = "/api/leads/export";

// A large export takes longer to build and download than a page of JSON.
const EXPORT_TIMEOUT_MS = 60_000;

function messageForStatus(status: number): string {
  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 404) {
    return "That lead could not be found. It may have been removed.";
  }
  if (status >= 500) {
    return "Something went wrong on our side. Please try again.";
  }
  return "The request could not be completed. Please try again.";
}

/** Query params for the filters, leaving out empty ones. */
function filterParams({ search, budget, status }: LeadExportQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (budget) params.set("budget", budget);
  if (status) params.set("status", status);
  return params;
}

export function buildLeadListUrl(query: LeadListQuery): string {
  const params = filterParams(query);
  params.set("page", String(query.page));
  params.set("limit", String(query.limit));
  return `${ADMIN_LEADS_ENDPOINT}?${params.toString()}`;
}

export function buildLeadExportUrl(filters: LeadExportQuery): string {
  const query = filterParams(filters).toString();
  return query ? `${ADMIN_LEADS_EXPORT_ENDPOINT}?${query}` : ADMIN_LEADS_EXPORT_ENDPOINT;
}

export function fetchLeads(
  query: LeadListQuery,
  signal?: AbortSignal,
): Promise<ApiDataResult<LeadListResponse>> {
  return requestJson<LeadListResponse>(buildLeadListUrl(query), { signal, messageForStatus });
}

export async function fetchLead(
  id: string,
  signal?: AbortSignal,
): Promise<ApiDataResult<Lead>> {
  const result = await requestJson<{ lead: Lead }>(
    `${ADMIN_LEADS_ENDPOINT}/${encodeURIComponent(id)}`,
    { signal, messageForStatus },
  );
  return result.ok ? { ok: true, data: result.data.lead } : result;
}

/** Downloads every lead matching the filters as CSV, built by the server. */
export function downloadLeadsCsv(filters: LeadExportQuery): Promise<ApiDataResult<DownloadedFile>> {
  return requestFile(buildLeadExportUrl(filters), {
    contentType: "text/csv",
    fallbackFilename: "leaddesk-leads.csv",
    timeoutMs: EXPORT_TIMEOUT_MS,
    messageForStatus,
  });
}

export function updateLeadStatus(
  id: string,
  status: LeadStatus,
): Promise<ApiDataResult<LeadStatusUpdateResponse>> {
  return requestJson<LeadStatusUpdateResponse>(
    `${ADMIN_LEADS_ENDPOINT}/${encodeURIComponent(id)}`,
    { method: "PATCH", body: { status }, messageForStatus },
  );
}
