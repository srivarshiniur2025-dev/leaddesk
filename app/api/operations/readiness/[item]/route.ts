import type { NextRequest } from "next/server";
import { readJsonBody } from "@/lib/api/parse-json-body";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { assertAdminSession } from "@/lib/auth/session";
import { NotFoundError } from "@/lib/errors/app-error";
import { recordManualReadiness } from "@/lib/operations/readiness";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { readinessItemIdSchema, readinessUpdateSchema } from "@/lib/validation/readiness.schema";

interface ReadinessRouteContext {
  params: Promise<{ item: string }>;
}

/** Admin only: records the outcome of a manual release-readiness check. */
export async function PUT(request: NextRequest, context: ReadinessRouteContext) {
  try {
    assertSameOrigin(request);
    await assertAdminSession(request);

    const itemResult = readinessItemIdSchema.safeParse((await context.params).item);
    if (!itemResult.success) {
      throw new NotFoundError("Unknown readiness item");
    }

    const update = readinessUpdateSchema.parse(await readJsonBody(request));

    const record = await recordManualReadiness(itemResult.data, update.state, update.note ?? null);
    return successResponse({
      record: {
        id: record._id,
        state: record.state,
        note: record.note,
        recordedIn: record.recordedIn,
        updatedAt: record.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
