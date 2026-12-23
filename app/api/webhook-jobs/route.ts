import type { NextRequest } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { parseWebhookJobsQuery } from "@/lib/validation/webhook-jobs.schema";
import { countWebhookJobsByStatus, listWebhookJobs } from "@/lib/webhooks/webhook-jobs";

/**
 * Admin only: the most recent webhook jobs, newest first, and how many jobs
 * are in each state. Open `/api/webhook-jobs?status=failed` while signed in
 * to see failed deliveries.
 */
export async function GET(request: NextRequest) {
  try {
    await assertAdminSession(request);
    const query = parseWebhookJobsQuery(request.nextUrl.searchParams);
    const [jobs, counts] = await Promise.all([listWebhookJobs(query), countWebhookJobsByStatus()]);
    return successResponse({ jobs, counts });
  } catch (error) {
    return handleApiError(error);
  }
}
