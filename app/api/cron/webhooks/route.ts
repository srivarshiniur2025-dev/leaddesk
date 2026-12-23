import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertCronRequest } from "@/lib/auth/cron";
import { ServiceUnavailableError } from "@/lib/errors/app-error";
import { describeJobError, recordJobRun } from "@/lib/operations/job-runs";
import { processDueWebhookJobs } from "@/lib/webhooks/process-webhook-jobs";

/**
 * Scheduled every 15 minutes (see vercel.json): delivers webhook jobs that
 * are due, including retries. Requires `Authorization: Bearer <CRON_SECRET>`.
 * Answers 503 while WEBHOOK_URL isn't configured, so the run shows as failed.
 * Every authenticated run is recorded for the Operations page.
 */
export async function GET(request: Request) {
  try {
    assertCronRequest(request);

    const startedAt = new Date();
    try {
      const result = await processDueWebhookJobs();
      if (!result.configured) {
        throw new ServiceUnavailableError("Webhook delivery is not configured.");
      }
      const { delivered, retrying, failed } = result;
      await recordJobRun({
        job: "webhook-deliveries",
        request,
        startedAt,
        outcome: "succeeded",
        detail: `${delivered} delivered, ${retrying} retrying, ${failed} failed`,
      });
      return successResponse({ delivered, retrying, failed });
    } catch (error) {
      await recordJobRun({
        job: "webhook-deliveries",
        request,
        startedAt,
        outcome: "failed",
        detail: describeJobError(error),
      });
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
