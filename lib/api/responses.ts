import "server-only";
import { MongoServerError } from "mongodb";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, RateLimitError } from "@/lib/errors/app-error";
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  ErrorCode,
  FieldErrors,
} from "@/types/api";

const MONGO_DUPLICATE_KEY_ERROR = 11000;

export function successResponse<T>(
  data: T,
  status = 200,
): NextResponse<ApiSuccessResponse<T>> {
  return NextResponse.json({ success: true, data }, { status });
}

function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  details?: FieldErrors,
): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    { success: false, error: { code, message, details } },
    { status },
  );
}

function rateLimitResponse(error: RateLimitError): NextResponse<ApiErrorResponse> {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        retryAfterSeconds: error.retryAfterSeconds,
      },
    },
    {
      status: error.statusCode,
      headers: { "Retry-After": String(error.retryAfterSeconds) },
    },
  );
}

function toFieldErrors(error: z.ZodError): {
  formErrors: string[];
  fieldErrors: FieldErrors;
} {
  const { formErrors, fieldErrors } = z.flattenError(error);
  const cleaned: FieldErrors = {};

  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages) && messages.length > 0) {
      cleaned[field] = messages;
    }
  }

  return { formErrors, fieldErrors: cleaned };
}

/**
 * Converts any thrown value into a consistent JSON error response.
 * Unexpected errors are logged on the server and returned as a generic 500
 * so stack traces and internal details never reach the client.
 */
export function handleApiError(error: unknown): NextResponse<ApiErrorResponse> {
  // Next.js throws internal signals too, for example to stop prerendering a
  // route at build time once it reads the request's cookies. Those must reach
  // Next.js instead of becoming a 500 response.
  unstable_rethrow(error);

  if (error instanceof RateLimitError) {
    return rateLimitResponse(error);
  }

  if (error instanceof AppError) {
    return errorResponse(
      error.statusCode,
      error.code,
      error.message,
      error.details,
    );
  }

  if (error instanceof z.ZodError) {
    const { formErrors, fieldErrors } = toFieldErrors(error);
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      formErrors[0] ?? "Invalid request data",
      fieldErrors,
    );
  }

  if (
    error instanceof MongoServerError &&
    error.code === MONGO_DUPLICATE_KEY_ERROR
  ) {
    return errorResponse(409, "CONFLICT", "A record with these details already exists");
  }

  console.error("Unhandled API error:", error);
  return errorResponse(
    500,
    "INTERNAL_SERVER_ERROR",
    "Something went wrong. Please try again later.",
  );
}
