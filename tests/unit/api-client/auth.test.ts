import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOGIN_ENDPOINT, loginAdmin } from "@/lib/api-client/auth";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("loginAdmin", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("POSTs only the password as JSON", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { authenticated: true } }, 200));

    await expect(loginAdmin({ password: "secret" })).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(LOGIN_ENDPOINT);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ password: "secret" });
  });

  it("returns the API's generic message for a wrong password", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { success: false, error: { code: "UNAUTHORIZED", message: "Sign-in failed. Check your password and try again." } },
        401,
      ),
    );

    await expect(loginAdmin({ password: "wrong" })).resolves.toMatchObject({
      ok: false,
      message: "Sign-in failed. Check your password and try again.",
    });
  });

  it("explains a rate limit even when the response is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("Too Many Requests", { status: 429 }));

    await expect(loginAdmin({ password: "secret" })).resolves.toEqual({
      ok: false,
      message: expect.stringContaining("Too many sign-in attempts"),
    });
  });

  it("handles network failures without throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(loginAdmin({ password: "secret" })).resolves.toEqual({
      ok: false,
      message: expect.stringContaining("couldn't reach the server"),
    });
  });
});
