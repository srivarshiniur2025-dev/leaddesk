import { postJson, type ApiRequestResult } from "@/lib/api-client/request";
import type { AdminLoginInput } from "@/lib/validation/auth.schema";

export const LOGIN_ENDPOINT = "/api/auth/login";
export const LOGOUT_ENDPOINT = "/api/auth/logout";

function loginMessageForStatus(status: number): string {
  if (status === 401) {
    return "Sign-in failed. Check your password and try again.";
  }
  if (status === 429) {
    return "Too many sign-in attempts. Please wait a few minutes and try again.";
  }
  if (status === 404 || status >= 500) {
    return "Sign-in is temporarily unavailable. Please try again later.";
  }
  return "Sign-in failed. Please try again.";
}

/** Sends the admin password to `POST /api/auth/login`. The session cookie is set by the response. Never throws. */
export function loginAdmin(credentials: AdminLoginInput): Promise<ApiRequestResult> {
  return postJson(LOGIN_ENDPOINT, credentials, loginMessageForStatus);
}

/** Asks the server to expire the session cookie. Never throws. */
export function logoutAdmin(): Promise<ApiRequestResult> {
  return postJson(LOGOUT_ENDPOINT, {}, () => "Sign-out failed. Please try again.");
}
