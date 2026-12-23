import "server-only";
import { MongoServerError, ObjectId, type Collection, type Filter } from "mongodb";
import { getLeadsCollection } from "@/lib/db/collections";
import type { LeadEnquiryInput } from "@/lib/validation/lead.schema";
import type { LeadDocument } from "@/types/lead";

const MONGO_DUPLICATE_KEY_ERROR = 11000;
export const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_SAVE_ATTEMPTS = 3;

export interface SaveLeadResult {
  /** false when a recent lead with the same email or phone was updated instead. */
  created: boolean;
}

/**
 * Saves an enquiry. Duplicate rule: when a lead was created in the last 24
 * hours with the same email (already lowercased by validation) or the same
 * phone, that lead is updated instead of creating a new one. An email match
 * wins over a phone match, so when the email and the phone belong to two
 * different recent leads, only the email's lead is updated and the two are
 * never merged. In that conflict the email-matched lead retains its own phone.
 * Otherwise an update synchronizes both duplicate keys with the contact details and keeps
 * the lead's status, status history, source and createdAt. A submission that
 * only matches leads older than 24 hours creates a new lead.
 */
export async function saveLeadEnquiry(
  enquiry: LeadEnquiryInput,
): Promise<SaveLeadResult> {
  const leads = await getLeadsCollection();

  for (let attempt = 1; ; attempt += 1) {
    const now = new Date();
    const windowStart = new Date(now.getTime() - DUPLICATE_WINDOW_MS);

    await releaseExpiredDuplicateKeys(leads, enquiry, windowStart);

    try {
      const updated =
        (await updateRecentLead(leads, { "duplicateKeys.email": enquiry.email }, enquiry, now, windowStart)) ||
        (await updateRecentLead(leads, { "duplicateKeys.phone": enquiry.phone }, enquiry, now, windowStart));
      if (updated) {
        return { created: false };
      }

      await leads.insertOne(newLead(enquiry, now));
      return { created: true };
    } catch (error) {
      // Another submission with the same email or phone created its lead
      // between the lookup above and this insert, and the unique index
      // rejected the second lead. Going round again updates that lead instead.
      if (!isDuplicateKeyError(error) || attempt === MAX_SAVE_ATTEMPTS) {
        throw error;
      }
    }
  }
}

/** Leads older than the window stop claiming this email and phone, so a new lead can use them. */
async function releaseExpiredDuplicateKeys(
  leads: Collection<LeadDocument>,
  enquiry: LeadEnquiryInput,
  windowStart: Date,
): Promise<void> {
  await Promise.all([
    leads.updateMany(
      { "duplicateKeys.email": enquiry.email, createdAt: { $lt: windowStart } },
      { $unset: { "duplicateKeys.email": "" } },
    ),
    leads.updateMany(
      { "duplicateKeys.phone": enquiry.phone, createdAt: { $lt: windowStart } },
      { $unset: { "duplicateKeys.phone": "" } },
    ),
  ]);
}

async function updateRecentLead(
  leads: Collection<LeadDocument>,
  match: Filter<LeadDocument>,
  enquiry: LeadEnquiryInput,
  now: Date,
  windowStart: Date,
): Promise<boolean> {
  // The honeypot field (`website`) is deliberately not copied.
  const target = await leads.findOne({ ...match, createdAt: { $gte: windowStart } });
  if (!target) return false;
  const phoneOwner = await leads.findOne({ "duplicateKeys.phone": enquiry.phone, createdAt: { $gte: windowStart } });
  const phone = phoneOwner && !phoneOwner._id.equals(target._id) ? target.phone : enquiry.phone;
  const result = await leads.updateOne(
    { _id: target._id, ...match, createdAt: { $gte: windowStart } },
    {
      $set: {
        name: enquiry.name,
        email: enquiry.email,
        phone,
        "duplicateKeys.email": enquiry.email,
        "duplicateKeys.phone": phone,
        company: enquiry.company,
        budget: enquiry.budget,
        message: enquiry.message,
        updatedAt: now,
      },
    },
  );
  return result.matchedCount === 1;
}

function newLead(enquiry: LeadEnquiryInput, now: Date): LeadDocument {
  return {
    _id: new ObjectId(),
    name: enquiry.name,
    email: enquiry.email,
    phone: enquiry.phone,
    company: enquiry.company,
    budget: enquiry.budget,
    message: enquiry.message,
    source: "website",
    status: "new",
    statusHistory: [{ status: "new", changedAt: now }],
    duplicateKeys: { email: enquiry.email, phone: enquiry.phone },
    createdAt: now,
    updatedAt: now,
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === MONGO_DUPLICATE_KEY_ERROR;
}
