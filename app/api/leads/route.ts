import type { NextRequest } from "next/server";
import { readJsonBody } from "@/lib/api/parse-json-body";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { getClientIpConfig } from "@/lib/config/env";
import {
  RequestRejectedError,
  ServiceUnavailableError,
} from "@/lib/errors/app-error";
import { listLeads } from "@/lib/leads/list-leads";
import { saveLeadEnquiry } from "@/lib/leads/save-lead-enquiry";
import { enforceLeadSubmissionRateLimit } from "@/lib/rate-limit/lead-submission";
import { getClientIp, toRateLimitKey } from "@/lib/security/client-ip";
import { isHoneypotTriggered } from "@/lib/security/honeypot";
import { parseLeadListQuery } from "@/lib/validation/lead-query.schema";
import { leadEnquirySchema } from "@/lib/validation/lead.schema";

/**
 * Admin only: one page of leads with search, filters, pagination and summary
 * counts. Reading the request's cookies makes this run on every request; it
 * is never prerendered or cached.
 */
export async function GET(request: NextRequest) {
  try {
    await assertAdminSession(request);
    const query = parseLeadListQuery(request.nextUrl.searchParams);
    return successResponse(await listLeads(query));
  } catch (error) {
    return handleApiError(error);
  }
}

/** Public: the enquiry form submits here. */
export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);

    // Bots are turned away before they count toward any rate limit or touch the database.
    if (isHoneypotTriggered(body)) {
      console.warn("Lead submission rejected: honeypot field was filled.");
      throw new RequestRejectedError();
    }

    const clientIp = getClientIp(request.headers, getClientIpConfig());
    if (!clientIp) {
      console.error(
        "Lead submission rejected: client IP could not be determined. Check TRUSTED_IP_HEADER or the deployment's proxy headers.",
      );
      throw new ServiceUnavailableError(
        "Enquiries can't be accepted right now. Please try again later.",
      );
    }

    // Counted before validation, so invalid submissions use up attempts too.
    await enforceLeadSubmissionRateLimit(toRateLimitKey(clientIp));

    const enquiry = leadEnquirySchema.parse(body);
    await saveLeadEnquiry(enquiry);

    // Same response for new and repeat submissions, so the API doesn't reveal
    // which email addresses or phone numbers are already stored.
    return successResponse({ received: true }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
