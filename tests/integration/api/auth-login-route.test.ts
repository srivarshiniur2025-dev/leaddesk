import bcrypt from "bcrypt";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { POST } from "@/app/api/auth/login/route";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { FakeRedis } from "../../mocks/fake-upstash-redis";

vi.mock("@upstash/redis", async () => {
  const { FakeRedis: Fake } = await import("../../mocks/fake-upstash-redis");
  return { Redis: Fake };
});

const PASSWORD = "correct horse battery staple";
const SESSION_SECRET = "test-session-secret-that-is-at-least-32-chars";
const CLIENT_IP = "203.0.113.7";
const FIFTEEN_MINUTES = 15 * 60 * 1000;
const GENERIC_FAILURE = "Sign-in failed. Check your password and try again.";

// Cost 4 keeps the tests fast; production hashes use cost 12.
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await bcrypt.hash(PASSWORD, 4);
});

function postLogin(
  body: unknown,
  headers: Record<string, string> = { "x-vercel-forwarded-for": CLIENT_IP },
): Promise<Response> {
  return POST(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function sessionTokenFrom(response: Response): string | undefined {
  const header = response.headers.get("set-cookie") ?? "";
  return new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`).exec(header)?.[1];
}

describe("POST /api/auth/login", () => {
  let consoleSpies: MockInstance[];

  beforeEach(() => {
    FakeRedis.reset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T10:00:00Z"));
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubEnv("ADMIN_PASSWORD_HASH", passwordHash);
    vi.stubEnv("SESSION_SECRET", SESSION_SECRET);
    consoleSpies = (["log", "info", "warn", "error"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("correct password", () => {
    it("returns 200 and sets a signed, expiring session cookie", async () => {
      const response = await postLogin({ password: PASSWORD });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true, data: { authenticated: true } });

      const token = sessionTokenFrom(response);
      expect(token).toBeDefined();
      await expect(verifySessionToken(token)).resolves.toMatchObject({ role: "admin" });

      const cookie = response.headers.get("set-cookie") ?? "";
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toContain("Path=/");
      expect(cookie).toContain("Max-Age=28800");
    });

    it("marks the cookie Secure in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      const response = await postLogin({ password: PASSWORD });

      expect(response.headers.get("set-cookie")).toMatch(/Secure/i);
    });
  });

  describe("invalid credentials and input", () => {
    it("returns a generic 401 without a cookie for a wrong password", async () => {
      const response = await postLogin({ password: "wrong password" });

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        success: false,
        error: { code: "UNAUTHORIZED", message: GENERIC_FAILURE },
      });
      expect(response.headers.get("set-cookie")).toBeNull();
    });

    it("does not accept a password that only differs by surrounding spaces", async () => {
      const response = await postLogin({ password: ` ${PASSWORD} ` });

      expect(response.status).toBe(401);
    });

    it.each([
      ["an empty password", { password: "" }],
      ["a missing password", {}],
      ["a non-string password", { password: 12345 }],
      ["unexpected fields", { password: PASSWORD, role: "admin" }],
      ["an oversized password", { password: "x".repeat(257) }],
    ])("rejects %s with 400 and no cookie", async (_case, body) => {
      const response = await postLogin(body);

      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
      expect(response.headers.get("set-cookie")).toBeNull();
    });

    it("rejects malformed JSON with 400", async () => {
      const response = await postLogin("{password:");

      expect(response.status).toBe(400);
    });
  });

  describe("missing configuration", () => {
    it.each(["ADMIN_PASSWORD_HASH", "SESSION_SECRET"])(
      "returns a controlled 503 when %s is missing",
      async (variable) => {
        vi.stubEnv(variable, undefined);

        const response = await postLogin({ password: PASSWORD });
        const body = await response.json();

        expect(response.status).toBe(503);
        expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
        expect(JSON.stringify(body)).not.toContain(variable);
        expect(response.headers.get("set-cookie")).toBeNull();
      },
    );

    it("returns 503 when the stored hash is not a bcrypt hash", async () => {
      vi.stubEnv("ADMIN_PASSWORD_HASH", PASSWORD);

      const response = await postLogin({ password: PASSWORD });

      expect(response.status).toBe(503);
    });
  });

  describe("brute-force protection: 5 attempts per IP per 15 minutes", () => {
    it("blocks the sixth attempt with 429, even with the correct password", async () => {
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        expect((await postLogin({ password: `guess-${attempt}` })).status).toBe(401);
      }

      const response = await postLogin({ password: PASSWORD });

      expect(response.status).toBe(429);
      expect(response.headers.get("Retry-After")).toBe("900");
      expect((await response.json()).error).toEqual({
        code: "RATE_LIMITED",
        message: "Too many sign-in attempts. Please try again in about 15 minutes.",
        retryAfterSeconds: 900,
      });
      expect(response.headers.get("set-cookie")).toBeNull();
    });

    it("allows sign-in again once the 15-minute window has passed", async () => {
      for (let attempt = 1; attempt <= 6; attempt += 1) {
        await postLogin({ password: "wrong" });
      }

      vi.setSystemTime(Date.now() + FIFTEEN_MINUTES);

      expect((await postLogin({ password: PASSWORD })).status).toBe(200);
    });

    it("counts invalid requests and keeps login attempts separate from enquiries", async () => {
      await postLogin({ password: "" });
      await postLogin({ password: "wrong" });

      expect(FakeRedis.countAttempts("admin-login")).toBe(2);
      expect(FakeRedis.countAttempts("lead-submission")).toBe(0);
    });

    it("limits each IP separately", async () => {
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await postLogin({ password: "wrong" });
      }

      const otherClient = await postLogin(
        { password: PASSWORD },
        { "x-vercel-forwarded-for": "198.51.100.20" },
      );
      expect(otherClient.status).toBe(200);
    });

    it("fails closed with 503 when Redis is unavailable", async () => {
      FakeRedis.failWith(new Error("ECONNREFUSED example.upstash.io"));

      const response = await postLogin({ password: PASSWORD });
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(JSON.stringify(body)).not.toMatch(/upstash|redis|ECONNREFUSED/i);
      expect(response.headers.get("set-cookie")).toBeNull();
    });

    it("fails closed with 503 when the client IP cannot be identified", async () => {
      const response = await postLogin({ password: PASSWORD }, { "x-forwarded-for": CLIENT_IP });

      expect(response.status).toBe(503);
      expect(response.headers.get("set-cookie")).toBeNull();
    });
  });

  it("never logs or returns the submitted password or the stored hash", async () => {
    const responses = [
      await postLogin({ password: "wrong-but-secret-guess" }),
      await postLogin({ password: PASSWORD }),
    ];
    vi.stubEnv("SESSION_SECRET", undefined);
    responses.push(await postLogin({ password: PASSWORD }));
    FakeRedis.failWith(new Error("down"));
    responses.push(await postLogin({ password: PASSWORD }));

    const logged = JSON.stringify(consoleSpies.flatMap((spy) => spy.mock.calls), (_key, value) =>
      value instanceof Error ? `${value.message} ${value.stack}` : value,
    );
    for (const secret of [PASSWORD, "wrong-but-secret-guess", passwordHash]) {
      expect(logged).not.toContain(secret);
    }

    for (const response of responses) {
      const body = await response.text();
      expect(body).not.toContain(PASSWORD);
      expect(body).not.toContain(passwordHash);
    }
  });
});
