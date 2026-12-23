import { ObjectId } from "mongodb";
import { after, type NextRequest } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { ValidationError } from "@/lib/errors/app-error";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { leadIdSchema } from "@/lib/validation/lead.schema";
import { processDueWebhookJobs } from "@/lib/webhooks/process-webhook-jobs";
import { requeueFailedWebhookJob } from "@/lib/webhooks/webhook-jobs";

interface WebhookJobRouteContext {
  params: Promise<{ id: string }>;
}

/** Admin only: gives a failed webhook job a fresh set of attempts and tries it once the response is sent. */
export async function POST(request: NextRequest, context: WebhookJobRouteContext) {
  try {
    assertSameOrigin(request);
    await assertAdminSession(request);

    // Job ids are ObjectIds too, so the lead id format applies.
    const idResult = leadIdSchema.safeParse((await context.params).id);
    if (!idResult.success) {
      throw new ValidationError("Invalid webhook job id");
    }

    const job = await requeueFailedWebhookJob(idResult.data);
    after(() =>
      processDueWebhookJobs({ jobId: new ObjectId(job.id) }).catch((error: unknown) => {
        console.error("Webhook delivery after a manual retry failed:", error);
      }),
    );

    return successResponse({ job });
  } catch (error) {
    return handleApiError(error);
  }
}
