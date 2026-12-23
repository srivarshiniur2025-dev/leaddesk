import { handleApiError, successResponse } from "@/lib/api/responses";
import { clearSessionCookie } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/same-origin";

/**
 * Signs the admin out by expiring the session cookie. Sessions are stateless
 * JWTs, so a copied token stays valid until it expires; rotating SESSION_SECRET
 * invalidates every session at once.
 */
export async function POST(request: Request) {
  try {
    // Stops another site from silently signing the admin out.
    assertSameOrigin(request);

    const response = successResponse({ signedOut: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
