import "server-only";
import { getLeadsCollection } from "@/lib/db/collections";
import { buildLeadFilter } from "@/lib/leads/list-leads";
import { toCsv, UTF8_BOM } from "@/lib/utils/csv";
import type { LeadExportQuery } from "@/lib/validation/lead-query.schema";
import { LEAD_BUDGET_LABELS, LEAD_STATUS_LABELS, type LeadDocument } from "@/types/lead";

export const LEAD_CSV_COLUMNS = [
  "name",
  "email",
  "phone",
  "company",
  "budget",
  "message",
  "status",
  "createdAt",
  "updatedAt",
] as const;

type LeadExportDocument = Pick<LeadDocument, (typeof LEAD_CSV_COLUMNS)[number]>;

// Only the exported fields are read from the database.
const EXPORT_PROJECTION = {
  _id: 0,
  ...Object.fromEntries(LEAD_CSV_COLUMNS.map((column) => [column, 1])),
};

// Spreadsheets read budgets and statuses best as the labels the dashboard
// shows. Dates are ISO 8601 in UTC, so they're unambiguous and sort correctly.
function toCsvRow(lead: LeadExportDocument): string[] {
  return [
    lead.name,
    lead.email,
    lead.phone,
    lead.company,
    LEAD_BUDGET_LABELS[lead.budget],
    lead.message,
    LEAD_STATUS_LABELS[lead.status],
    lead.createdAt.toISOString(),
    lead.updatedAt.toISOString(),
  ];
}

/**
 * Every lead matching the filters, newest first (the dashboard's order), as
 * CSV text with a header row. No matches gives just the header row.
 */
export async function exportLeadsCsv(filters: LeadExportQuery): Promise<string> {
  const leads = await getLeadsCollection();
  const cursor = leads
    .find<LeadExportDocument>(buildLeadFilter(filters), { projection: EXPORT_PROJECTION })
    .sort({ createdAt: -1, _id: -1 });

  const rows: string[][] = [[...LEAD_CSV_COLUMNS]];
  for await (const lead of cursor) {
    rows.push(toCsvRow(lead));
  }

  return UTF8_BOM + toCsv(rows);
}

/** "leaddesk-leads-2026-12-22.csv", dated in UTC like the timestamps inside. */
export function leadExportFilename(now: Date): string {
  return `leaddesk-leads-${now.toISOString().slice(0, 10)}.csv`;
}
