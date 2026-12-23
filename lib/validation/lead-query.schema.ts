import { z } from "zod";
import { parseQueryParams } from "@/lib/validation/query-params";
import { LEAD_BUDGETS, LEAD_STATUSES } from "@/types/lead";

// Shared by the dashboard and `GET /api/leads`, so it must not import anything server-only.

export const DEFAULT_LEADS_PAGE_SIZE = 10;
export const MAX_LEADS_PAGE_SIZE = 50;
export const MAX_LEADS_PAGE = 10_000;
export const MAX_LEAD_SEARCH_LENGTH = 100;

// `?budget=` from an empty filter means "no filter", not an invalid value.
function blankToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

/**
 * Also accepts a range written the short way, in any case: `1L-5L` is read
 * as `1l_to_5l`. The result must still be one of LEAD_BUDGETS.
 */
function normalizeBudget(value: unknown): unknown {
  const blankChecked = blankToUndefined(value);
  if (typeof blankChecked !== "string") return blankChecked;
  return blankChecked.trim().toLowerCase().replace(/^(\d+[kl])-(\d+[kl])$/, "$1_to_$2");
}

function positiveIntegerParam(name: string, max: number, fallback: number) {
  return z.preprocess(
    blankToUndefined,
    z
      .string()
      .regex(/^\d{1,9}$/, `${name} must be a positive whole number`)
      .transform(Number)
      .pipe(
        z
          .number()
          .min(1, `${name} must be at least 1`)
          .max(max, `${name} must be at most ${max}`),
      )
      .default(fallback),
  );
}

/**
 * Query string of `GET /api/leads`. Every value arrives as a string and is
 * turned into a plain, typed value here; the MongoDB filter is built from
 * these values on the server, never from client-supplied objects.
 * Unknown parameters are rejected.
 */
export const leadListQuerySchema = z.strictObject({
  search: z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .max(MAX_LEAD_SEARCH_LENGTH, `search must be at most ${MAX_LEAD_SEARCH_LENGTH} characters`)
      .optional(),
  ),
  budget: z.preprocess(
    normalizeBudget,
    z
      .enum(LEAD_BUDGETS, { error: `budget must be one of: ${LEAD_BUDGETS.join(", ")}` })
      .optional(),
  ),
  status: z.preprocess(
    blankToUndefined,
    z
      .enum(LEAD_STATUSES, { error: `status must be one of: ${LEAD_STATUSES.join(", ")}` })
      .optional(),
  ),
  page: positiveIntegerParam("page", MAX_LEADS_PAGE, 1),
  limit: positiveIntegerParam("limit", MAX_LEADS_PAGE_SIZE, DEFAULT_LEADS_PAGE_SIZE),
});

export type LeadListQuery = z.output<typeof leadListQuerySchema>;

/**
 * Query string of `GET /api/leads/export`: the same filters as the list,
 * without paging, because the export always contains every matching lead.
 */
export const leadExportQuerySchema = leadListQuerySchema.pick({
  search: true,
  budget: true,
  status: true,
});

export type LeadExportQuery = z.output<typeof leadExportQuerySchema>;

export function parseLeadListQuery(params: URLSearchParams): LeadListQuery {
  return parseQueryParams(leadListQuerySchema, params);
}

export function parseLeadExportQuery(params: URLSearchParams): LeadExportQuery {
  return parseQueryParams(leadExportQuerySchema, params);
}
