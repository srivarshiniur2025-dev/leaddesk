import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/logout/route";
import { GET as listLeads } from "@/app/api/leads/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";

function logoutRequest(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/auth/logout", { method: "POST", headers });
}

describe("POST /api/auth/logout", () => {
  it("expires the session cookie", async () => {
    const response = await POST(logoutRequest({ "sec-fetch-site": "same-origin" }));
    const cookie = response.headers.get("set-cookie") ?? "";

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: { signedOut: true } });
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(cookie).toContain("Max-Age=0");
  });

  it("leaves the browser with a cookie that admin endpoints refuse", async () => {
    vi.stubEnv("SESSION_SECRET", "test-session-secret-that-is-at-least-32-chars");
    const response = await POST(logoutRequest({ "sec-fetch-site": "same-origin" }));
    const cookieAfterLogout = (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const listResponse = await listLeads(
      new NextRequest("http://localhost/api/leads", { headers: { cookie: cookieAfterLogout } }),
    );

    expect(cookieAfterLogout).toBe(`${SESSION_COOKIE_NAME}=`);
    expect(listResponse.status).toBe(401);
  });

  it("refuses a cross-site request, so another site can't sign the admin out", async () => {
    const response = await POST(logoutRequest({ "sec-fetch-site": "cross-site" }));

    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
