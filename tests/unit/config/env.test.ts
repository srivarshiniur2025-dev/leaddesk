import { describe, expect, it, vi } from "vitest";
import {
  getAuthEnv,
  getCronEnv,
  getDatabaseEnv,
  getSessionEnv,
  getWebhookEnv,
} from "@/lib/config/env";

const VALID_BCRYPT_HASH =
  "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234";

describe("getDatabaseEnv", () => {
  it("returns validated database settings", () => {
    vi.stubEnv("MONGODB_URI", "mongodb+srv://user:pass@cluster.example.net");
    vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");

    expect(getDatabaseEnv()).toEqual({
      MONGODB_URI: "mongodb+srv://user:pass@cluster.example.net",
      MONGODB_DB_NAME: "leaddesk_test",
    });
  });

  it("throws a descriptive error when a variable is missing", () => {
    vi.stubEnv("MONGODB_URI", undefined);
    vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");

    expect(() => getDatabaseEnv()).toThrow("MONGODB_URI is required");
  });

  it("rejects a URI that is not a MongoDB connection string", () => {
    vi.stubEnv("MONGODB_URI", "https://example.com");
    vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");

    expect(() => getDatabaseEnv()).toThrow(
      "MONGODB_URI must start with mongodb:// or mongodb+srv://",
    );
  });

  it("never includes secret values in the error message", () => {
    vi.stubEnv("MONGODB_URI", "postgres://user:super-secret@host");
    vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");

    expect(() => getDatabaseEnv()).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("super-secret"),
      }),
    );
  });
});

describe("getSessionEnv", () => {
  it("needs only SESSION_SECRET", () => {
    vi.stubEnv("ADMIN_PASSWORD_HASH", undefined);
    vi.stubEnv("SESSION_SECRET", "x".repeat(32));

    expect(getSessionEnv()).toEqual({ SESSION_SECRET: "x".repeat(32) });
  });

  it("rejects a missing session secret", () => {
    vi.stubEnv("SESSION_SECRET", undefined);

    expect(() => getSessionEnv()).toThrow("SESSION_SECRET is required");
  });
});

describe("getAuthEnv", () => {
  it("returns validated auth settings", () => {
    vi.stubEnv("ADMIN_PASSWORD_HASH", VALID_BCRYPT_HASH);
    vi.stubEnv("SESSION_SECRET", "x".repeat(32));

    expect(getAuthEnv()).toEqual({
      ADMIN_PASSWORD_HASH: VALID_BCRYPT_HASH,
      SESSION_SECRET: "x".repeat(32),
    });
  });

  it("rejects a plain-text password and a short session secret", () => {
    vi.stubEnv("ADMIN_PASSWORD_HASH", "my-password");
    vi.stubEnv("SESSION_SECRET", "too-short");

    expect(() => getAuthEnv()).toThrow(/ADMIN_PASSWORD_HASH must be a bcrypt hash/);
    expect(() => getAuthEnv()).toThrow(/SESSION_SECRET must be at least 32/);
  });
});

describe("getWebhookEnv", () => {
  it("returns the URL and the optional signing secret", () => {
    vi.stubEnv("WEBHOOK_URL", "https://hooks.example.com/leaddesk");
    vi.stubEnv("WEBHOOK_SIGNING_SECRET", undefined);

    expect(getWebhookEnv()).toEqual({
      WEBHOOK_URL: "https://hooks.example.com/leaddesk",
      WEBHOOK_SIGNING_SECRET: undefined,
    });
  });

  it("allows http outside production only", () => {
    vi.stubEnv("WEBHOOK_URL", "http://localhost:4000/hook");
    vi.stubEnv("NODE_ENV", "development");
    expect(getWebhookEnv().WEBHOOK_URL).toBe("http://localhost:4000/hook");

    vi.stubEnv("NODE_ENV", "production");
    expect(() => getWebhookEnv()).toThrow("WEBHOOK_URL must use https in production");
  });

  it("rejects a missing URL and a short signing secret without showing their values", () => {
    vi.stubEnv("WEBHOOK_URL", undefined);
    vi.stubEnv("WEBHOOK_SIGNING_SECRET", "short-secret-value");

    expect(() => getWebhookEnv()).toThrow(/WEBHOOK_URL must be a valid http\(s\) URL/);
    expect(() => getWebhookEnv()).toThrow(/WEBHOOK_SIGNING_SECRET must be at least 32/);
    expect(() => getWebhookEnv()).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("short-secret-value") }),
    );
  });
});

describe("getRateLimitEnv", () => {
  it("requires https, and allows http only for localhost outside production", async () => {
    const { getRateLimitEnv } = await import("@/lib/config/env");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
    expect(getRateLimitEnv().UPSTASH_REDIS_REST_URL).toBe("https://example.upstash.io");

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "http://localhost:8079");
    expect(getRateLimitEnv().UPSTASH_REDIS_REST_URL).toBe("http://localhost:8079");

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "http://example.upstash.io");
    expect(() => getRateLimitEnv()).toThrow("must use https");

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "http://localhost:8079");
    expect(() => getRateLimitEnv()).toThrow("must use https");
  });
});

describe("getCronEnv", () => {
  it("returns a valid CRON_SECRET", () => {
    vi.stubEnv("CRON_SECRET", "a1b2c3d4e5f6a7b8c9d0");

    expect(getCronEnv()).toEqual({ CRON_SECRET: "a1b2c3d4e5f6a7b8c9d0" });
  });

  it.each([
    ["missing", undefined, "CRON_SECRET is required"],
    ["shorter than 16 characters", "short", "CRON_SECRET must be at least 16"],
    ["containing a space", "a1b2c3d4 e5f6a7b8c9", "CRON_SECRET must not contain spaces"],
  ])("rejects a secret that is %s", (_case, value, message) => {
    vi.stubEnv("CRON_SECRET", value);

    expect(() => getCronEnv()).toThrow(message);
  });
});
