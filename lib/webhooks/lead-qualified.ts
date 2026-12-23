import "server-only";
import { ObjectId } from "mongodb";
import type { LeadDocument } from "@/types/lead";
import type { WebhookJobDocument } from "@/types/webhook";

/**
 * The outbox job for a lead that has just become qualified. The payload is a
 * snapshot taken now, so a later edit to the lead doesn't change what this
 * event reports. The job is due immediately.
 */
export function buildLeadQualifiedJob(lead: LeadDocument, qualifiedAt: Date): WebhookJobDocument {
  const _id = new ObjectId();

  return {
    _id,
    event: "lead.qualified",
    leadId: lead._id,
    payload: {
      event: "lead.qualified",
      eventId: _id.toHexString(),
      leadId: lead._id.toHexString(),
      name: lead.name,
      email: lead.email,
      company: lead.company,
      budget: lead.budget,
      status: "qualified",
      timestamp: qualifiedAt.toISOString(),
    },
    status: "pending",
    attempts: 0,
    nextAttemptAt: qualifiedAt,
    lockedUntil: null,
    lockId: null,
    lastAttemptAt: null,
    lastError: null,
    deliveredAt: null,
    createdAt: qualifiedAt,
    updatedAt: qualifiedAt,
  };
}
