import "server-only";
import type { Lead, LeadDocument, LeadListItem } from "@/types/lead";

export type LeadListDocument = Omit<LeadDocument, "message" | "statusHistory">;

/** Converts a stored lead into its JSON-safe API shape (string id, ISO dates). */
export function toLead(document: LeadDocument): Lead {
  return {
    ...toLeadListItem(document),
    message: document.message,
    statusHistory: document.statusHistory.map((change) => ({
      status: change.status,
      changedAt: change.changedAt.toISOString(),
    })),
  };
}

export function toLeadListItem(document: LeadListDocument): LeadListItem {
  // Fields are copied one by one so nothing unexpected in the document
  // (for example a future internal field) leaks into API responses.
  return {
    id: document._id.toHexString(),
    name: document.name,
    email: document.email,
    phone: document.phone,
    company: document.company,
    budget: document.budget,
    source: document.source,
    status: document.status,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}
