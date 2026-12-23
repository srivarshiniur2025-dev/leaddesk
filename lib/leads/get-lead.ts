import "server-only";
import { ObjectId } from "mongodb";
import { getLeadsCollection } from "@/lib/db/collections";
import { toLead } from "@/lib/leads/lead-mappers";
import type { Lead } from "@/types/lead";

/** `id` must already be validated as a 24-character hex string. */
export async function getLeadById(id: string): Promise<Lead | null> {
  const leads = await getLeadsCollection();
  const document = await leads.findOne({ _id: new ObjectId(id) });
  return document ? toLead(document) : null;
}
