import { decodeJwt, decodeProtectedHeader, SignJWT, UnsecuredJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertAdminSession,
  clearSessionCookie,
  createSessionToken,
  getAdminSession,
  requireAdminSession,
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  setSessionCookie,
  verifySessionToken,
} from "@/lib/auth/session";
import { UnauthorizedError } from "@/lib/errors/app-error";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

const SECRET = "test-session-secret-that-is-at-least-32-chars";
const START = new Date("2026-01-01T10:00:00Z");
const SESSION_MS = SESSION_DURATION_SECONDS * 1000;

function keyFor(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

function validClaims(jwt: SignJWT): SignJWT {
  const now = Math.floor(Date.now() / 1000);
  return jwt
    .setSubject("admin")
    .setIssuer("leaddesk")
    .setAudience("leaddesk:admin")
    .setIssuedAt(now)
    .setExpirationTime(now + SESSION_DURATION_SECONDS);
}

function mockSessionCookie(value: string | undefined) {
  vi.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      name === SESSION_COOKIE_NAME && value !== undefined ? { name, value } : undefined,
  } as unknown as Awaited<ReturnType<typeof cookies>>);
}

describe("session tokens", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    vi.stubEnv("SESSION_SECRET", SECRET);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("creates a token that verifies and reports when it expires", async () => {
    const token = await createSessionToken();

    await expect(verifySessionToken(token)).resolves.toEqual({
      role: "admin",
      expiresAt: new Date(START.getTime() + SESSION_MS),
    });
  });

  it("puts only standard claims in the token, signed with HS256", async () => {
    const token = await createSessionToken();

    expect(decodeProtectedHeader(token)).toEqual({ alg: "HS256", typ: "JWT" });
    expect(Object.keys(decodeJwt(token)).sort()).toEqual(["aud", "exp", "iat", "iss", "sub"]);
    expect(decodeJwt(token).sub).toBe("admin");
  });

  it("accepts the token until it expires and rejects it from then on", async () => {
    const token = await createSessionToken();

    vi.setSystemTime(START.getTime() + SESSION_MS - 1000);
    await expect(verifySessionToken(token)).resolves.not.toBeNull();

    vi.setSystemTime(START.getTime() + SESSION_MS);
    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it("rejects a token whose payload was edited", async () => {
    const [header, , signature] = (await createSessionToken()).split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: "admin",
        iss: "leaddesk",
        aud: "leaddesk:admin",
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600,
      }),
    ).toString("base64url");

    await expect(
      verifySessionToken(`${header}.${forgedPayload}.${signature}`),
    ).resolves.toBeNull();
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await validClaims(new SignJWT({}))
      .setProtectedHeader({ alg: "HS256" })
      .sign(keyFor("another-secret-that-is-at-least-32-characters"));

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it('rejects an unsigned token (alg "none")', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = new UnsecuredJWT({})
      .setSubject("admin")
      .setIssuer("leaddesk")
      .setAudience("leaddesk:admin")
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .encode();

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it("rejects a token signed with the right secret but a different algorithm", async () => {
    const token = await validClaims(new SignJWT({}))
      .setProtectedHeader({ alg: "HS512" })
      .sign(keyFor(SECRET));

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it("rejects a correctly signed token that has no expiry", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("admin")
      .setIssuer("leaddesk")
      .setAudience("leaddesk:admin")
      .setIssuedAt()
      .sign(keyFor(SECRET));

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it("rejects a correctly signed token that is valid for longer than a session", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await validClaims(new SignJWT({}))
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(now - SESSION_DURATION_SECONDS - 60)
      .setExpirationTime(now + 3600)
      .sign(keyFor(SECRET));

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it("rejects a correctly signed token meant for another audience", async () => {
    const token = await validClaims(new SignJWT({}))
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("someone-else")
      .sign(keyFor(SECRET));

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it.each([undefined, "", "not-a-jwt", "a.b.c"])("rejects %j", async (token) => {
    await expect(verifySessionToken(token)).resolves.toBeNull();
  });

  it("treats everyone as signed out when SESSION_SECRET is missing", async () => {
    const token = await createSessionToken();
    vi.stubEnv("SESSION_SECRET", undefined);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(verifySessionToken(token)).resolves.toBeNull();
    await expect(createSessionToken()).rejects.toThrow("SESSION_SECRET is required");
    expect(consoleError).toHaveBeenCalled();
  });
});

describe("reading the session from the request", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", SECRET);
  });

  it("returns the admin session when the cookie holds a valid token", async () => {
    mockSessionCookie(await createSessionToken());

    await expect(getAdminSession()).resolves.toMatchObject({ role: "admin" });
    await expect(requireAdminSession()).resolves.toMatchObject({ role: "admin" });
  });

  it("returns null when there is no cookie", async () => {
    mockSessionCookie(undefined);

    await expect(getAdminSession()).resolves.toBeNull();
  });

  it("redirects pages to the login page when the session is invalid", async () => {
    mockSessionCookie("tampered.token.value");

    await expect(requireAdminSession()).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    expect(redirect).toHaveBeenCalledWith("/admin/login");
  });

});

describe("assertAdminSession (Route Handlers)", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", SECRET);
  });

  function requestWithCookie(cookie?: string): NextRequest {
    return new NextRequest("http://localhost/api/leads", {
      headers: cookie ? { cookie } : {},
    });
  }

  it("returns the session when the request carries a valid session cookie", async () => {
    const request = requestWithCookie(`${SESSION_COOKIE_NAME}=${await createSessionToken()}`);

    await expect(assertAdminSession(request)).resolves.toMatchObject({ role: "admin" });
  });

  it.each([
    ["no cookie", undefined],
    ["a tampered cookie", `${SESSION_COOKIE_NAME}=tampered.token.value`],
    ["a different cookie", "other=value"],
  ])("throws an UnauthorizedError for %s", async (_case, cookie) => {
    await expect(assertAdminSession(requestWithCookie(cookie))).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });
});

describe("session cookie", () => {
  function setCookieHeader(response: NextResponse): string {
    return response.headers.get("set-cookie") ?? "";
  }

  it("is HttpOnly, SameSite=Lax, site-wide and lasts as long as the token", () => {
    const response = NextResponse.json({});
    setSessionCookie(response, "signed-token");
    const header = setCookieHeader(response);

    expect(header).toContain(`${SESSION_COOKIE_NAME}=signed-token`);
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=Lax/i);
    expect(header).toContain("Path=/");
    expect(header).toContain(`Max-Age=${SESSION_DURATION_SECONDS}`);
  });

  it("is Secure in production only", () => {
    const development = NextResponse.json({});
    setSessionCookie(development, "signed-token");
    expect(setCookieHeader(development)).not.toMatch(/Secure/i);

    vi.stubEnv("NODE_ENV", "production");
    const production = NextResponse.json({});
    setSessionCookie(production, "signed-token");
    expect(setCookieHeader(production)).toMatch(/Secure/i);
  });

  it("is expired immediately on sign-out", () => {
    const response = NextResponse.json({});
    clearSessionCookie(response);
    const header = setCookieHeader(response);

    expect(header).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(header).toContain("Max-Age=0");
    expect(header).toMatch(/HttpOnly/i);
  });
});
