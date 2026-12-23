import type { NextRequest } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { ValidationError } from "@/lib/errors/app-error";
import { leadIdSchema } from "@/lib/validation/lead.schema";
import { getWebhookJob } from "@/lib/webhooks/webhook-jobs";

interface WebhookJobRouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Admin only: one webhook job. The id is also the event's `eventId`, so a
 * receiver's report about an event can be looked up directly.
 */
export async function GET(request: NextRequest, context: WebhookJobRouteContext) {
  try {
    await assertAdminSession(request);

    // Job ids are ObjectIds too, so the lead id format applies.
    const idResult = leadIdSchema.safeParse((await context.params).id);
    if (!idResult.success) {
      throw new ValidationError("Invalid webhook job id");
    }

    return successResponse({ job: await getWebhookJob(idResult.data) });
  } catch (error) {
    return handleApiError(error);
  }
}
