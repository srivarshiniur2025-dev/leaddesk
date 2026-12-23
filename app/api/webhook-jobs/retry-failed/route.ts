import { after, type NextRequest } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { processDueWebhookJobs } from "@/lib/webhooks/process-webhook-jobs";
import { requeueAllFailedWebhookJobs } from "@/lib/webhooks/webhook-jobs";

/**
 * Admin only: gives every failed webhook job a fresh set of attempts, for
 * example after the receiver was down for a long time. One batch is sent
 * once the response is sent; the rest wait for the next delivery run.
 */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await assertAdminSession(request);

    const requeued = await requeueAllFailedWebhookJobs();
    if (requeued > 0) {
      after(() =>
        processDueWebhookJobs().catch((error: unknown) => {
          console.error("Webhook delivery after retrying failed jobs failed:", error);
        }),
      );
    }

    return successResponse({ requeued });
  } catch (error) {
    return handleApiError(error);
  }
}
