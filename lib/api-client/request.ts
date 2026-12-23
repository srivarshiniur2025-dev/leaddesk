import type { ApiResponse, FieldErrors } from "@/types/api";

const REQUEST_TIMEOUT_MS = 15_000;

export type ApiRequestResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors?: FieldErrors };

export type ApiDataResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      /** HTTP status, or null when no response arrived (network failure, timeout, cancelled). */
      status: number | null;
      message: string;
      fieldErrors?: FieldErrors;
    };

type FailedRequest = Extract<ApiDataResult<never>, { ok: false }>;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT";
  body?: unknown;
  /** Lets the caller cancel a request whose result is no longer needed. */
  signal?: AbortSignal;
  messageForStatus: (status: number) => string;
}

/**
 * Sends the request, or describes why no response arrived (timeout,
 * cancellation, network failure). Never throws.
 */
async function send(
  url: string,
  init: RequestInit,
  { signal, timeoutMs }: { signal?: AbortSignal; timeoutMs: number },
): Promise<{ ok: true; response: Response } | FailedRequest> {
  const timeout = AbortSignal.timeout(timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    return { ok: true, response };
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return {
        ok: false,
        status: null,
        message: "The server took too long to respond. Please try again.",
      };
    }
    if (signal?.aborted) {
      return { ok: false, status: null, message: "The request was cancelled." };
    }
    return {
      ok: false,
      status: null,
      message:
        "We couldn't reach the server. Check your internet connection and try again.",
    };
  }
}

/** Describes an unsuccessful response, preferring the API's own error message. */
function toFailure(
  status: number,
  body: ApiResponse<unknown> | null,
  messageForStatus: (status: number) => string,
): FailedRequest {
  if (body?.success === false) {
    return {
      ok: false,
      status,
      message: body.error.message,
      fieldErrors: body.error.details,
    };
  }
  return { ok: false, status, message: messageForStatus(status) };
}

function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  if (typeof value !== "object" || value === null || !("success" in value)) {
    return false;
  }

  if (value.success === true) {
    return "data" in value;
  }

  return (
    value.success === false &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error &&
    typeof value.error.message === "string"
  );
}

async function readApiResponse(
  response: Response,
): Promise<ApiResponse<unknown> | null> {
  // A missing route returns Next.js's HTML 404 page, not JSON.
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return null;
  }

  try {
    const body: unknown = await response.json();
    return isApiResponse(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * Calls one of this app's API routes and returns its `data`.
 * Never throws: every outcome, including network failures and timeouts, is
 * returned as a result. Success is reported only when the API explicitly
 * responds with `{ success: true }`. `messageForStatus` supplies the message
 * when the response has no usable JSON error.
 */
export async function requestJson<T>(
  url: string,
  { method = "GET", body, signal, messageForStatus }: RequestOptions,
): Promise<ApiDataResult<T>> {
  const sent = await send(
    url,
    {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    { signal, timeoutMs: REQUEST_TIMEOUT_MS },
  );
  if (!sent.ok) {
    return sent;
  }

  const { response } = sent;
  const result = await readApiResponse(response);
  if (response.ok && result?.success === true) {
    // The shape of `data` is defined by our own API route for this URL.
    return { ok: true, data: result.data as T };
  }

  return toFailure(response.status, result, messageForStatus);
}

export interface DownloadedFile {
  blob: Blob;
  filename: string;
}

interface FileRequestOptions {
  /** Expected Content-Type, e.g. "text/csv". Anything else counts as a failure. */
  contentType: string;
  /** Used when the response doesn't name the file. */
  fallbackFilename: string;
  timeoutMs: number;
  messageForStatus: (status: number) => string;
}

// Matches the quoted filename our API routes send, e.g. attachment; filename="leads.csv"
const FILENAME_PATTERN = /filename="([^"]+)"/;

/**
 * GETs a file from one of this app's API routes. Never throws: failures are
 * returned with the API's JSON error message when there is one.
 */
export async function requestFile(
  url: string,
  { contentType, fallbackFilename, timeoutMs, messageForStatus }: FileRequestOptions,
): Promise<ApiDataResult<DownloadedFile>> {
  const sent = await send(url, { headers: { Accept: contentType } }, { timeoutMs });
  if (!sent.ok) {
    return sent;
  }

  const { response } = sent;
  const receivedType = response.headers.get("content-type") ?? "";
  if (!response.ok || !receivedType.startsWith(contentType)) {
    return toFailure(response.status, await readApiResponse(response), messageForStatus);
  }

  try {
    const blob = await response.blob();
    const filename =
      FILENAME_PATTERN.exec(response.headers.get("content-disposition") ?? "")?.[1] ??
      fallbackFilename;
    return { ok: true, data: { blob, filename } };
  } catch {
    return {
      ok: false,
      status: null,
      message: "The download was interrupted. Please try again.",
    };
  }
}

/** POSTs `body` as JSON and reports only whether it succeeded. Never throws. */
export async function postJson(
  url: string,
  body: unknown,
  messageForStatus: (status: number) => string,
): Promise<ApiRequestResult> {
  const result = await requestJson<unknown>(url, { method: "POST", body, messageForStatus });

  if (result.ok) {
    return { ok: true };
  }
  return result.fieldErrors
    ? { ok: false, message: result.message, fieldErrors: result.fieldErrors }
    : { ok: false, message: result.message };
}
