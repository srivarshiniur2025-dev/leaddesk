import { z } from "zod";
import { parseQueryParams } from "@/lib/validation/query-params";
import { WEBHOOK_JOB_STATUSES } from "@/types/webhook";

export const DEFAULT_WEBHOOK_JOBS_LIMIT = 20;
export const MAX_WEBHOOK_JOBS_LIMIT = 100;

/** Query string of `GET /api/webhook-jobs`. Unknown parameters are rejected. */
export const webhookJobsQuerySchema = z.strictObject({
  status: z
    .enum(WEBHOOK_JOB_STATUSES, { error: `status must be one of: ${WEBHOOK_JOB_STATUSES.join(", ")}` })
    .optional(),
  leadId: z
    .string()
    .regex(/^[a-f\d]{24}$/i, "leadId must be a 24-character lead id")
    .optional(),
  limit: z
    .string()
    .regex(/^\d{1,3}$/, "limit must be a whole number")
    .transform(Number)
    .pipe(
      z
        .number()
        .min(1, "limit must be at least 1")
        .max(MAX_WEBHOOK_JOBS_LIMIT, `limit must be at most ${MAX_WEBHOOK_JOBS_LIMIT}`),
    )
    .default(DEFAULT_WEBHOOK_JOBS_LIMIT),
});

export type WebhookJobsQuery = z.output<typeof webhookJobsQuerySchema>;

export function parseWebhookJobsQuery(params: URLSearchParams): WebhookJobsQuery {
  return parseQueryParams(webhookJobsQuerySchema, params);
}
