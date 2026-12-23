import type { NextRequest } from "next/server";
import { handleApiError } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { exportLeadsCsv, leadExportFilename } from "@/lib/leads/export-leads";
import { parseLeadExportQuery } from "@/lib/validation/lead-query.schema";

/**
 * Admin only: every lead matching `search`, `budget` and `status` (the same
 * filters as `GET /api/leads`) as a CSV download. Errors are JSON, like the
 * rest of the API.
 */
export async function GET(request: NextRequest) {
  try {
    await assertAdminSession(request);
    const filters = parseLeadExportQuery(request.nextUrl.searchParams);
    const csv = await exportLeadsCsv(filters);

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${leadExportFilename(new Date())}"`,
        // Lead data must not be kept by the browser or any shared cache.
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
