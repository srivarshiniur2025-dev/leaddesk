export type ErrorCode =
  | "VALIDATION_ERROR"
  | "REQUEST_REJECTED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_SERVER_ERROR"
  | "SERVICE_UNAVAILABLE";

/** Validation messages keyed by field name, e.g. `{ email: ["Enter a valid email address"] }`. */
export type FieldErrors = Record<string, string[]>;

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: FieldErrors;
    /** Present on 429 responses; mirrors the Retry-After header. */
    retryAfterSeconds?: number;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
