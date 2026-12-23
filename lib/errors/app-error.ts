import type { ErrorCode, FieldErrors } from "@/types/api";

/**
 * An expected error whose message is safe to show to the client.
 * Anything that is not an AppError is treated as an unexpected 500.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: FieldErrors;

  constructor(
    message: string,
    statusCode: number,
    code: ErrorCode,
    details?: FieldErrors,
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message = "Invalid request data", details?: FieldErrors) {
    super(message, 400, "VALIDATION_ERROR", details);
  }
}

/** A request refused for abuse-prevention reasons. The message is deliberately vague. */
export class RequestRejectedError extends AppError {
  constructor(message = "Your enquiry could not be submitted. Please try again later.") {
    super(message, 400, "REQUEST_REJECTED");
  }
}

export class RateLimitError extends AppError {
  readonly retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number) {
    super(message, 429, "RATE_LIMITED");
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** A dependency (database, rate limiter, configuration) is unavailable. Never includes the cause. */
export class ServiceUnavailableError extends AppError {
  constructor(message = "This service is temporarily unavailable. Please try again later.") {
    super(message, 503, "SERVICE_UNAVAILABLE");
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You don't have permission to do that") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409, "CONFLICT");
  }
}
