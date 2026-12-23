import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertCronRequest } from "@/lib/auth/cron";
import { describeJobError, recordJobRun } from "@/lib/operations/job-runs";
import { getDailySummary } from "@/lib/reports/daily-summary";
import { parseDailySummaryQuery } from "@/lib/validation/daily-summary.schema";

/**
 * Scheduled daily at 18:30 Asia/Kolkata (see vercel.json): counts the leads
 * created yesterday in Asia/Kolkata. `?date=YYYY-MM-DD` re-runs an earlier
 * day that was missed. Requires `Authorization: Bearer <CRON_SECRET>`. The
 * summary is also logged, so it appears in the deployment's logs, and every
 * authenticated run is recorded for the Operations page.
 */
export async function GET(request: Request) {
  try {
    assertCronRequest(request);
    const { date } = parseDailySummaryQuery(new URL(request.url).searchParams);

    const startedAt = new Date();
    try {
      const summary = await getDailySummary(startedAt, date);
      console.info("Daily lead summary:", JSON.stringify(summary));
      await recordJobRun({
        job: "daily-summary",
        request,
        startedAt,
        outcome: "succeeded",
        detail: `${summary.totalLeads} ${summary.totalLeads === 1 ? "lead" : "leads"} on ${summary.date}`,
      });
      return successResponse(summary);
    } catch (error) {
      await recordJobRun({ job: "daily-summary", request, startedAt, outcome: "failed", detail: describeJobError(error) });
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
