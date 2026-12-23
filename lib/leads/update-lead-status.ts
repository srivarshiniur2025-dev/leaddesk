import "server-only";
import { MongoServerError, ObjectId } from "mongodb";
import { getLeadsCollection, getWebhookJobsCollection } from "@/lib/db/collections";
import { getMongoClient } from "@/lib/db/mongodb";
import { ServiceUnavailableError } from "@/lib/errors/app-error";
import { toLead } from "@/lib/leads/lead-mappers";
import { buildLeadQualifiedJob } from "@/lib/webhooks/lead-qualified";
import type { LeadStatus, LeadStatusUpdateResponse } from "@/types/lead";

export interface LeadStatusUpdateResult extends LeadStatusUpdateResponse {
  /** Set when this change made the lead qualified and a webhook job was queued. */
  webhookJobId: ObjectId | null;
}

/**
 * Sets a lead's status and appends `{ status, changedAt }` to its history.
 * Returns null if the lead doesn't exist.
 *
 * `status: { $ne: status }` in the filter means "only if it's actually
 * changing" is checked and written as a single step, so two identical
 * requests at the same moment add one history entry, not two. `$push`
 * appends on the server, so concurrent changes never overwrite each
 * other's entries the way a read-modify-write of the whole array would.
 *
 * When the lead becomes qualified, a `lead.qualified` webhook job is saved
 * in the same transaction: the status change and its job are committed
 * together or not at all. Because only the request that actually changes
 * the status gets past the filter, each transition queues exactly one job.
 *
 * The commit waits for a majority of the replica set, so a committed change
 * and its job survive the loss of the primary server.
 *
 * `id` must already be validated as a 24-character hex string.
 */
export async function updateLeadStatus(
  id: string,
  status: LeadStatus,
): Promise<LeadStatusUpdateResult | null> {
  const [leads, webhookJobs, client] = await Promise.all([
    getLeadsCollection(),
    getWebhookJobsCollection(),
    getMongoClient(),
  ]);
  const _id = new ObjectId(id);

  const session = client.startSession();
  try {
    // withTransaction runs the callback again if a concurrent change to the
    // same lead conflicts with it, so the filter is always checked afresh.
    return await session.withTransaction(async () => {
      const now = new Date();
      const updated = await leads.findOneAndUpdate(
        { _id, status: { $ne: status } },
        {
          $set: { status, updatedAt: now },
          $push: { statusHistory: { status, changedAt: now } },
        },
        { returnDocument: "after", session },
      );

      if (!updated) {
        // Nothing matched: either the lead doesn't exist or it already has this status.
        const current = await leads.findOne({ _id }, { session });
        return current ? { lead: toLead(current), changed: false, webhookJobId: null } : null;
      }

      let webhookJobId: ObjectId | null = null;
      if (status === "qualified") {
        const job = buildLeadQualifiedJob(updated, now);
        await webhookJobs.insertOne(job, { session });
        webhookJobId = job._id;
      }

      return { lead: toLead(updated), changed: true, webhookJobId };
    }, { writeConcern: { w: "majority" } });
  } catch (error) {
    if (isTransactionsUnsupported(error)) {
      console.error(
        "Lead status change refused: MongoDB transactions need a replica set (MongoDB Atlas clusters are one). " +
          "MONGODB_URI points to a standalone server.",
      );
      throw new ServiceUnavailableError("Status changes are temporarily unavailable. Please try again later.");
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

/**
 * A standalone server refuses transactions with "Transaction numbers are only
 * allowed on a replica set member or mongos". With retryWrites on (the
 * default) the driver replaces that with "This MongoDB deployment does not
 * support retryable writes", without an error code.
 */
function isTransactionsUnsupported(error: unknown): boolean {
  return (
    error instanceof MongoServerError &&
    /only allowed on a replica set member|does not support retryable writes/i.test(error.message)
  );
}
