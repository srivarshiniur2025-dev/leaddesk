import type { NextRequest } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { runHealthCheck } from "@/lib/operations/health-check";
import { assertSameOrigin } from "@/lib/security/same-origin";

/** Admin only: safe, read-only checks. Each check reports its real outcome; failures show as "fail". */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await assertAdminSession(request);
    return successResponse(await runHealthCheck());
  } catch (error) {
    return handleApiError(error);
  }
}
