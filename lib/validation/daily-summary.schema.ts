import { z } from "zod";
import { parseQueryParams } from "@/lib/validation/query-params";

/** A real calendar date written as YYYY-MM-DD (so 2026-02-30 is rejected). */
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be written as YYYY-MM-DD")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, "date must be a real calendar date");

/** Query string of `GET /api/cron/daily`. Without `date`, the summary covers yesterday. */
export const dailySummaryQuerySchema = z.strictObject({
  date: calendarDate.optional(),
});

export type DailySummaryQuery = z.output<typeof dailySummaryQuerySchema>;

export function parseDailySummaryQuery(params: URLSearchParams): DailySummaryQuery {
  return parseQueryParams(dailySummaryQuerySchema, params);
}
