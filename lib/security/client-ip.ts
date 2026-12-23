import "server-only";
import { isIP } from "node:net";
import type { ClientIpConfig } from "@/lib/config/env";

/** Rate-limit identity used for every request when running `next dev` locally. */
export const LOCAL_DEVELOPMENT_CLIENT = "local-development";

/**
 * Returns the client IP from the one header our trusted proxy controls, or
 * null if it can't be determined reliably. Headers like X-Forwarded-For are
 * never read directly because anyone can send them.
 */
export function getClientIp(headers: Headers, config: ClientIpConfig): string | null {
  if (config.trustedHeader) {
    const value = headers.get(config.trustedHeader)?.trim() ?? "";

    // A list ("a, b") means something other than our proxy set the header; don't guess.
    return isIP(value) ? value : null;
  }

  return config.allowLocalFallback ? LOCAL_DEVELOPMENT_CLIENT : null;
}

/**
 * Converts an IP into the identity that is rate limited.
 * IPv6 users typically control a whole /64 block (18 quintillion addresses),
 * so limiting single IPv6 addresses would be trivial to bypass.
 */
export function toRateLimitKey(clientIp: string): string {
  if (isIP(clientIp) !== 6) {
    return clientIp;
  }

  const mappedIpv4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(clientIp);
  if (mappedIpv4?.[1]) {
    return mappedIpv4[1];
  }

  const [head = "", tail = ""] = clientIp.toLowerCase().split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missingGroups = 8 - headGroups.length - tailGroups.length;
  const groups = [
    ...headGroups,
    ...Array<string>(Math.max(missingGroups, 0)).fill("0"),
    ...tailGroups,
  ];

  const prefix = groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");

  return `${prefix}::/64`;
}
