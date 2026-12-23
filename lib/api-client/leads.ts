import { postJson, type ApiRequestResult } from "@/lib/api-client/request";
import type { LeadEnquiryInput } from "@/lib/validation/lead.schema";

export const LEADS_ENDPOINT = "/api/leads";

export type SubmitLeadEnquiryResult = ApiRequestResult;

function messageForStatus(status: number): string {
  if (status === 404) {
    return "Enquiries can't be received right now because the service is unavailable. Please try again later.";
  }
  if (status === 429) {
    return "Too many enquiries have been sent from your connection. Please wait a few minutes and try again.";
  }
  if (status >= 500) {
    return "Something went wrong on our side. Please try again later.";
  }
  return "Your enquiry could not be submitted. Please check your details and try again.";
}

/** Sends a validated enquiry to `POST /api/leads`. Never throws. */
export function submitLeadEnquiry(
  enquiry: LeadEnquiryInput,
): Promise<SubmitLeadEnquiryResult> {
  return postJson(
    LEADS_ENDPOINT,
    { ...enquiry, website: enquiry.website ?? "" },
    messageForStatus,
  );
}
