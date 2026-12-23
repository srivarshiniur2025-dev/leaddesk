import "server-only";
import { createHmac } from "node:crypto";
import type { WebhookEnv } from "@/lib/config/env";
import type { LeadQualifiedPayload } from "@/types/webhook";

export const WEBHOOK_TIMEOUT_MS = 10_000;
const MAX_ERROR_LENGTH = 500;

export type WebhookSendResult = { ok: true } | { ok: false; error: string };

/**
 * POSTs one event to WEBHOOK_URL. Only a 2xx answer counts as delivered.
 * Redirects are not followed, so lead data is only ever sent to the
 * configured URL. Never throws: every failure is returned as a short
 * message that is safe to store (it never contains the URL or secret).
 */
export async function sendWebhook(
  config: WebhookEnv,
  payload: LeadQualifiedPayload,
): Promise<WebhookSendResult> {
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "LeadDesk-Webhooks/1.0",
    "X-LeadDesk-Event": payload.event,
    "X-LeadDesk-Event-Id": payload.eventId,
  };
  if (config.WEBHOOK_SIGNING_SECRET) {
    // Lets the receiver check that the request came from LeadDesk and wasn't altered.
    const signature = createHmac("sha256", config.WEBHOOK_SIGNING_SECRET).update(body).digest("hex");
    headers["X-LeadDesk-Signature"] = `sha256=${signature}`;
  }

  let response: Response;
  try {
    response = await fetch(config.WEBHOOK_URL, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
  } catch (error) {
    return { ok: false, error: describeNetworkError(error) };
  }

  // The body isn't needed; cancelling it frees the connection.
  await response.body?.cancel().catch(() => {});

  if (response.status >= 200 && response.status < 300) {
    return { ok: true };
  }

  const redirectNote = response.status >= 300 && response.status < 400 ? " (redirects are not followed)" : "";
  return {
    ok: false,
    error: truncate(`HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}${redirectNote}`),
  };
}

function describeNetworkError(error: unknown): string {
  if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return `Timed out after ${WEBHOOK_TIMEOUT_MS / 1000} seconds`;
  }
  if (error instanceof Error) {
    const cause = error.cause as { code?: unknown } | undefined;
    const code = typeof cause?.code === "string" ? ` (${cause.code})` : "";
    return truncate(`Network error: ${error.message}${code}`);
  }
  return "Network error";
}

function truncate(message: string): string {
  return message.length > MAX_ERROR_LENGTH ? `${message.slice(0, MAX_ERROR_LENGTH - 1)}…` : message;
}
