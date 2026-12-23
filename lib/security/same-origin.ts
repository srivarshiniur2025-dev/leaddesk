import "server-only";
import { ForbiddenError } from "@/lib/errors/app-error";

const CROSS_SITE_MESSAGE = "This request was blocked because it didn't come from LeadDesk.";

/**
 * CSRF protection for state-changing requests that rely on the session cookie.
 *
 * Browsers label every request with where it came from, and a page on another
 * site can't change those labels:
 *  - `Sec-Fetch-Site` (all current browsers) must be "same-origin", or "none"
 *    for requests the user started directly.
 *  - Older browsers without it send `Origin`, whose host must match `Host`.
 * A request with neither header didn't come from a browser, so it can't be
 * a CSRF attack (which works by abusing a victim's browser and cookies). It
 * still needs a valid session cookie to do anything.
 *
 * The session cookie's SameSite=Lax setting is the first layer; this check
 * covers browsers or setups where that isn't enough.
 */
export function assertSameOrigin(request: Request): void {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) {
    if (fetchSite === "same-origin" || fetchSite === "none") {
      return;
    }
    throw new ForbiddenError(CROSS_SITE_MESSAGE);
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ForbiddenError(CROSS_SITE_MESSAGE);
  }

  if (originHost !== request.headers.get("host")) {
    throw new ForbiddenError(CROSS_SITE_MESSAGE);
  }
}
