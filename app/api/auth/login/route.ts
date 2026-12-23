import { readJsonBody } from "@/lib/api/parse-json-body";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import { getAuthEnv, getClientIpConfig, type AuthEnv } from "@/lib/config/env";
import { ServiceUnavailableError, UnauthorizedError } from "@/lib/errors/app-error";
import {
  enforceAdminLoginRateLimit,
  SIGN_IN_UNAVAILABLE_MESSAGE,
} from "@/lib/rate-limit/admin-login";
import { getClientIp, toRateLimitKey } from "@/lib/security/client-ip";
import { assertSameOrigin } from "@/lib/security/same-origin";
import { adminLoginSchema } from "@/lib/validation/auth.schema";

const INVALID_CREDENTIALS_MESSAGE =
  "Sign-in failed. Check your password and try again.";

function loadAuthConfig(): AuthEnv {
  try {
    return getAuthEnv();
  } catch (error) {
    // The message lists which variables are wrong, never their values.
    console.error(error instanceof Error ? error.message : error);
    throw new ServiceUnavailableError(SIGN_IN_UNAVAILABLE_MESSAGE);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);

    const clientIp = getClientIp(request.headers, getClientIpConfig());
    if (!clientIp) {
      console.error(
        "Admin login rejected: client IP could not be determined. Check TRUSTED_IP_HEADER or the deployment's proxy headers.",
      );
      throw new ServiceUnavailableError(SIGN_IN_UNAVAILABLE_MESSAGE);
    }

    // Counted before the password is checked, so every guess uses up an attempt.
    await enforceAdminLoginRateLimit(toRateLimitKey(clientIp));

    const { password } = adminLoginSchema.parse(body);
    const { ADMIN_PASSWORD_HASH } = loadAuthConfig();

    if (!(await verifyPassword(password, ADMIN_PASSWORD_HASH))) {
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const response = successResponse({ authenticated: true });
    setSessionCookie(response, await createSessionToken());
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
