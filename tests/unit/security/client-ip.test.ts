import { describe, expect, it } from "vitest";
import {
  getClientIp,
  LOCAL_DEVELOPMENT_CLIENT,
  toRateLimitKey,
} from "@/lib/security/client-ip";

const vercel = { trustedHeader: "x-vercel-forwarded-for", allowLocalFallback: false };

describe("getClientIp", () => {
  it("reads the IP from the trusted proxy header", () => {
    const headers = new Headers({ "x-vercel-forwarded-for": "203.0.113.7" });

    expect(getClientIp(headers, vercel)).toBe("203.0.113.7");
  });

  it("ignores a client-supplied X-Forwarded-For", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for": "203.0.113.7",
      "x-forwarded-for": "1.2.3.4",
    });

    expect(getClientIp(headers, vercel)).toBe("203.0.113.7");
    expect(getClientIp(new Headers({ "x-forwarded-for": "1.2.3.4" }), vercel)).toBeNull();
  });

  it("returns null when the trusted header is missing, malformed or a list", () => {
    expect(getClientIp(new Headers(), vercel)).toBeNull();
    expect(getClientIp(new Headers({ "x-vercel-forwarded-for": "not-an-ip" }), vercel)).toBeNull();
    expect(
      getClientIp(new Headers({ "x-vercel-forwarded-for": "1.2.3.4, 203.0.113.7" }), vercel),
    ).toBeNull();
  });

  it("returns null in production when no trusted header is configured", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });

    expect(getClientIp(headers, { trustedHeader: null, allowLocalFallback: false })).toBeNull();
  });

  it("uses a single shared identity during local development", () => {
    expect(getClientIp(new Headers(), { trustedHeader: null, allowLocalFallback: true })).toBe(
      LOCAL_DEVELOPMENT_CLIENT,
    );
  });

  it("supports IPv6 addresses", () => {
    const headers = new Headers({ "x-vercel-forwarded-for": "2001:db8::1" });

    expect(getClientIp(headers, vercel)).toBe("2001:db8::1");
  });
});

describe("toRateLimitKey", () => {
  it("uses IPv4 addresses as they are", () => {
    expect(toRateLimitKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("groups IPv6 addresses by their /64 network", () => {
    expect(toRateLimitKey("2001:db8:abcd:12:1:2:3:4")).toBe("2001:db8:abcd:12::/64");
    expect(toRateLimitKey("2001:db8:abcd:12::99")).toBe("2001:db8:abcd:12::/64");
    expect(toRateLimitKey("2001:0DB8::1")).toBe("2001:db8:0:0::/64");
  });

  it("treats IPv4-mapped IPv6 addresses as IPv4", () => {
    expect(toRateLimitKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("passes the local development identity through", () => {
    expect(toRateLimitKey(LOCAL_DEVELOPMENT_CLIENT)).toBe(LOCAL_DEVELOPMENT_CLIENT);
  });
});
