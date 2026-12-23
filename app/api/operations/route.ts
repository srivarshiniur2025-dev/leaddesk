import type { NextRequest } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { getOperationsOverview } from "@/lib/operations/overview";

/** Admin only: recorded automation runs, webhook health, database type, limitations and readiness. */
export async function GET(request: NextRequest) {
  try {
    await assertAdminSession(request);
    return successResponse(await getOperationsOverview());
  } catch (error) {
    return handleApiError(error);
  }
}
