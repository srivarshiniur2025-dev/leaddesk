import "server-only";
import { getLeadsCollection } from "@/lib/db/collections";
import { ValidationError } from "@/lib/errors/app-error";
import {
  LEAD_BUDGETS,
  LEAD_STATUSES,
  type LeadBudget,
  type LeadStatus,
} from "@/types/lead";

export const SUMMARY_TIME_ZONE = "Asia/Kolkata";
// India Standard Time is UTC+05:30 all year: India has no daylight saving time.
const KOLKATA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface KolkataDay {
  /** Calendar date in Asia/Kolkata, YYYY-MM-DD. */
  date: string;
  /** Midnight at the start of that date in Asia/Kolkata, as a UTC instant. */
  start: Date;
  /** Midnight at the start of the next date (exclusive). */
  end: Date;
}

/** One Asia/Kolkata calendar date (`YYYY-MM-DD`, already validated) as a half-open range [start, end). */
export function kolkataDay(date: string): KolkataDay {
  const start = new Date(Date.parse(`${date}T00:00:00Z`) - KOLKATA_OFFSET_MS);
  return { date, start, end: new Date(start.getTime() + DAY_MS) };
}

/** The calendar day before `now`'s date in Asia/Kolkata. */
export function previousKolkataDay(now: Date): KolkataDay {
  // Shifting by the offset turns Kolkata wall-clock time into UTC fields.
  const yesterday = new Date(now.getTime() + KOLKATA_OFFSET_MS - DAY_MS);
  return kolkataDay(yesterday.toISOString().slice(0, 10));
}

export interface DailySummary {
  date: string;
  timeZone: typeof SUMMARY_TIME_ZONE;
  /** The UTC instants covered: from (inclusive) to (exclusive). */
  from: string;
  to: string;
  /** When the summary was made; `byStatus` reflects the leads' statuses at this moment. */
  generatedAt: string;
  totalLeads: number;
  /**
   * Status of the leads created that day as of `generatedAt`, not at the end
   * of that day: a lead qualified the next morning counts as qualified.
   */
  byStatus: Record<LeadStatus, number>;
  byBudget: Record<LeadBudget, number>;
}

interface CountGroup {
  _id: string;
  count: number;
}

function toCounts<Key extends string>(keys: readonly Key[], groups: CountGroup[]): Record<Key, number> {
  const counts = Object.fromEntries(keys.map((key) => [key, 0])) as Record<Key, number>;
  for (const { _id, count } of groups) {
    if (_id in counts) counts[_id as Key] = count;
  }
  return counts;
}

/**
 * Counts of the leads created on one Asia/Kolkata day, in one aggregation:
 * `date` (to re-run a missed day) or, by default, yesterday. The day must
 * already have ended.
 */
export async function getDailySummary(now: Date = new Date(), date?: string): Promise<DailySummary> {
  const day = date ? kolkataDay(date) : previousKolkataDay(now);
  if (day.end.getTime() > now.getTime()) {
    throw new ValidationError("date must be a day that has already ended in Asia/Kolkata");
  }
  const leads = await getLeadsCollection();

  const [result] = await leads
    .aggregate<{ total: { count: number }[]; byStatus: CountGroup[]; byBudget: CountGroup[] }>([
      { $match: { createdAt: { $gte: day.start, $lt: day.end } } },
      {
        $facet: {
          total: [{ $count: "count" }],
          byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          byBudget: [{ $group: { _id: "$budget", count: { $sum: 1 } } }],
        },
      },
    ])
    .toArray();

  return {
    date: day.date,
    timeZone: SUMMARY_TIME_ZONE,
    from: day.start.toISOString(),
    to: day.end.toISOString(),
    generatedAt: now.toISOString(),
    totalLeads: result?.total[0]?.count ?? 0,
    byStatus: toCounts(LEAD_STATUSES, result?.byStatus ?? []),
    byBudget: toCounts(LEAD_BUDGETS, result?.byBudget ?? []),
  };
}
