import { after, type NextRequest } from "next/server";
import { readJsonBody } from "@/lib/api/parse-json-body";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { getLeadById } from "@/lib/leads/get-lead";
import { updateLeadStatus } from "@/lib/leads/update-lead-status";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { leadIdSchema, updateLeadStatusSchema } from "@/lib/validation/lead.schema";
import { processDueWebhookJobs } from "@/lib/webhooks/process-webhook-jobs";

interface LeadRouteContext {
  params: Promise<{ id: string }>;
}

async function parseLeadId(context: LeadRouteContext): Promise<string> {
  const result = leadIdSchema.safeParse((await context.params).id);
  if (!result.success) {
    throw new ValidationError("Invalid lead id");
  }
  return result.data;
}

/** Admin only: one lead with its message and full status history. */
export async function GET(request: NextRequest, context: LeadRouteContext) {
  try {
    await assertAdminSession(request);
    const lead = await getLeadById(await parseLeadId(context));
    if (!lead) {
      throw new NotFoundError("Lead not found");
    }
    return successResponse({ lead });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Admin only: changes a lead's status and records the change in its history. */
export async function PATCH(request: NextRequest, context: LeadRouteContext) {
  try {
    assertSameOrigin(request);
    await assertAdminSession(request);

    const id = await parseLeadId(context);
    const { status } = updateLeadStatusSchema.parse(await readJsonBody(request));

    const result = await updateLeadStatus(id, status);
    if (!result) {
      throw new NotFoundError("Lead not found");
    }

    const { webhookJobId } = result;
    if (webhookJobId) {
      // First delivery attempt once the response has been sent, so the admin
      // never waits for the receiver. If it fails or never runs, the job is
      // still saved and the scheduled worker retries it.
      after(() =>
        processDueWebhookJobs({ jobId: webhookJobId }).catch((error: unknown) => {
          console.error("Webhook delivery after a status change failed:", error);
        }),
      );
    }

    return successResponse({ lead: result.lead, changed: result.changed });
  } catch (error) {
    return handleApiError(error);
  }
}
