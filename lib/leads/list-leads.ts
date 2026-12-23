import "server-only";
import type { Collection, Filter } from "mongodb";
import { getLeadsCollection } from "@/lib/db/collections";
import { toLeadListItem, type LeadListDocument } from "@/lib/leads/lead-mappers";
import { escapeRegExp } from "@/lib/utils/escape-regexp";
import type { LeadListQuery } from "@/lib/validation/lead-query.schema";
import {
  LEAD_STATUSES,
  type LeadDocument,
  type LeadListResponse,
  type LeadStatus,
  type LeadSummary,
} from "@/types/lead";

// The table doesn't show the message or history, so they aren't loaded.
const LIST_PROJECTION = { message: 0, statusHistory: 0 } as const;

/**
 * Builds the MongoDB filter from already-validated, plain values. Client
 * input only ever becomes a string inside an escaped regex or an equality
 * match against an allowed enum value, never an operator or object.
 */
export function buildLeadFilter({
  search,
  budget,
  status,
}: Pick<LeadListQuery, "search" | "budget" | "status">): Filter<LeadDocument> {
  const filter: Filter<LeadDocument> = {};

  if (budget) {
    filter.budget = budget;
  }
  if (status) {
    filter.status = status;
  }

  if (search) {
    const contains = (text: string) => ({ $regex: escapeRegExp(text), $options: "i" });
    // Phone numbers are stored as 10 digits, so "98765 43210" should still match.
    const phoneSearch = search.replace(/[\s-]/g, "");

    filter.$or = [
      { name: contains(search) },
      { email: contains(search) },
      ...(phoneSearch ? [{ phone: contains(phoneSearch) }] : []),
    ];
  }

  return filter;
}

/** Lead counts per status across the whole collection, ignoring any filters. */
async function getLeadSummary(leads: Collection<LeadDocument>): Promise<LeadSummary> {
  const groups = await leads
    .aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])
    .toArray();

  const byStatus = Object.fromEntries(
    LEAD_STATUSES.map((status) => [status, 0]),
  ) as Record<LeadStatus, number>;
  let total = 0;

  for (const { _id, count } of groups) {
    total += count;
    if (_id in byStatus) {
      byStatus[_id as LeadStatus] = count;
    }
  }

  return { total, byStatus };
}

/** One page of leads matching the query, newest first, plus totals for pagination and the summary cards. */
export async function listLeads(query: LeadListQuery): Promise<LeadListResponse> {
  const leads = await getLeadsCollection();
  const filter = buildLeadFilter(query);
  const skip = (query.page - 1) * query.limit;

  const [documents, total, summary] = await Promise.all([
    leads
      .find<LeadListDocument>(filter, { projection: LIST_PROJECTION })
      // _id breaks ties between leads created in the same millisecond, so
      // pages never overlap or skip a lead.
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    leads.countDocuments(filter),
    getLeadSummary(leads),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  return {
    leads: documents.map(toLeadListItem),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasPreviousPage: query.page > 1,
      hasNextPage: query.page < totalPages,
    },
    summary,
  };
}
