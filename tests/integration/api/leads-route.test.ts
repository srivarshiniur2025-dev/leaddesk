import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/leads/route";
import { saveLeadEnquiry } from "@/lib/leads/save-lead-enquiry";
import { FakeRedis } from "../../mocks/fake-upstash-redis";

vi.mock("@upstash/redis", async () => {
  const { FakeRedis: Fake } = await import("../../mocks/fake-upstash-redis");
  return { Redis: Fake };
});

vi.mock("@/lib/leads/save-lead-enquiry", () => ({
  saveLeadEnquiry: vi.fn(async () => ({ created: true })),
}));

const HOUR = 60 * 60 * 1000;
const CLIENT_IP = "203.0.113.7";

const validEnquiry = {
  name: "Asha Rao",
  email: "asha@example.com",
  phone: "9876543210",
  company: "Acme Pvt. Ltd.",
  budget: "1l_to_5l",
  message: "We need a CRM integration.",
  website: "",
};

function postLead(
  body: unknown,
  headers: Record<string, string> = { "x-vercel-forwarded-for": CLIENT_IP },
): Promise<Response> {
  return POST(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
}

async function submitTimes(count: number, body: unknown = validEnquiry): Promise<Response[]> {
  const responses: Response[] = [];
  for (let index = 0; index < count; index += 1) {
    responses.push(await postLead(body));
  }
  return responses;
}

beforeEach(() => {
  FakeRedis.reset();
  vi.mocked(saveLeadEnquiry).mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T10:00:00Z"));
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/leads – enquiry validation", () => {
  it("accepts a valid enquiry and saves it trimmed, with the email in lowercase", async () => {
    const response = await postLead({ ...validEnquiry, name: "  Asha Rao ", email: " Asha@Example.COM " });

    expect(response.status).toBe(201);
    expect(saveLeadEnquiry).toHaveBeenCalledWith({ ...validEnquiry, name: "Asha Rao", email: "asha@example.com" });
  });

  it.each([
    ["a missing name", { name: undefined }, "name"],
    ["an empty name", { name: "  " }, "name"],
    ["an invalid email", { email: "asha@example" }, "email"],
    ["a phone number that isn't an Indian mobile number", { phone: "5123456789" }, "phone"],
    ["a phone number with a country code", { phone: "+919876543210" }, "phone"],
    ["a budget that isn't one of the options", { budget: "1 crore" }, "budget"],
    ["an empty message", { message: "" }, "message"],
  ])("rejects %s with 400, a message for that field, and saves nothing", async (_case, changes, field) => {
    const response = await postLead({ ...validEnquiry, ...changes });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(body.error.details)).toEqual([field]);
    expect(body.error.details[field][0]).toEqual(expect.any(String));
    expect(saveLeadEnquiry).not.toHaveBeenCalled();
  });

  it.each([
    ["malformed JSON", "{\"name\": \"Asha\","],
    ["an empty body", ""],
  ])("rejects %s with a safe 400 and saves nothing", async (_case, rawBody) => {
    const response = await POST(
      new Request("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-vercel-forwarded-for": CLIENT_IP },
        body: rawBody,
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Request body must be valid JSON" },
    });
    expect(saveLeadEnquiry).not.toHaveBeenCalled();
  });

  it.each([["an array", [validEnquiry]], ["a string", "hello"], ["null", null]])(
    "rejects a JSON body that is %s",
    async (_case, body) => {
      const response = await postLead(body);

      expect(response.status).toBe(400);
      expect(saveLeadEnquiry).not.toHaveBeenCalled();
    },
  );
});

describe("POST /api/leads – spam protection", () => {
  describe("honeypot", () => {
    it("lets a submission with an empty honeypot continue and saves it", async () => {
      const response = await postLead(validEnquiry);

      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ success: true, data: { received: true } });
      expect(saveLeadEnquiry).toHaveBeenCalledTimes(1);
    });

    it("rejects a filled honeypot with a generic error, without saving or counting it", async () => {
      const response = await postLead({ ...validEnquiry, website: "https://spam.example" });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.error.code).toBe("REQUEST_REJECTED");
      expect(body.error.message).not.toMatch(/honeypot|bot|website/i);
      expect(saveLeadEnquiry).not.toHaveBeenCalled();
      expect(FakeRedis.countAttempts()).toBe(0);
    });
  });

  describe("rate limiting: 5 per IP per rolling hour", () => {
    it("allows the first submission", async () => {
      const [first] = await submitTimes(1);

      expect(first?.status).toBe(201);
    });

    it("allows the fifth submission", async () => {
      const responses = await submitTimes(5);

      expect(responses.map((response) => response.status)).toEqual([201, 201, 201, 201, 201]);
      expect(saveLeadEnquiry).toHaveBeenCalledTimes(5);
    });

    it("rejects the sixth submission with 429, Retry-After and a clear message", async () => {
      const responses = await submitTimes(6);
      const sixth = responses[5];
      const body = await sixth?.json();

      expect(sixth?.status).toBe(429);
      expect(sixth?.headers.get("Retry-After")).toBe("3600");
      expect(body).toEqual({
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "You've reached the limit of 5 enquiries per hour. Please try again in about 60 minutes.",
          retryAfterSeconds: 3600,
        },
      });
      expect(saveLeadEnquiry).toHaveBeenCalledTimes(5);
    });

    it("accepts submissions again after the one-hour window", async () => {
      await submitTimes(5);
      expect((await postLead(validEnquiry)).status).toBe(429);

      vi.setSystemTime(Date.now() + HOUR);

      expect((await postLead(validEnquiry)).status).toBe(201);
    });

    it("counts each request exactly once", async () => {
      await submitTimes(3);

      expect(FakeRedis.countAttempts(CLIENT_IP)).toBe(3);
    });

    it("counts submissions that fail validation", async () => {
      const invalid = await submitTimes(5, { ...validEnquiry, phone: "123" });
      expect(invalid.map((response) => response.status)).toEqual([400, 400, 400, 400, 400]);

      expect((await postLead(validEnquiry)).status).toBe(429);
      expect(saveLeadEnquiry).not.toHaveBeenCalled();
    });

    it("cannot be bypassed by sending a different X-Forwarded-For each time", async () => {
      for (let index = 1; index <= 5; index += 1) {
        await postLead(validEnquiry, {
          "x-vercel-forwarded-for": CLIENT_IP,
          "x-forwarded-for": `10.0.0.${index}`,
        });
      }

      const response = await postLead(validEnquiry, {
        "x-vercel-forwarded-for": CLIENT_IP,
        "x-forwarded-for": "10.0.0.99",
      });
      expect(response.status).toBe(429);
    });

    it("limits IPs independently", async () => {
      await submitTimes(5);

      const otherClient = await postLead(validEnquiry, { "x-vercel-forwarded-for": "198.51.100.20" });
      expect(otherClient.status).toBe(201);
    });
  });

  describe("failing closed", () => {
    it("rejects with 503 and saves nothing when Redis is unavailable", async () => {
      FakeRedis.failWith(new Error("ECONNREFUSED example.upstash.io"));

      const response = await postLead(validEnquiry);
      const body = await response.json();

      expect(response.status).toBe(503);
      expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
      expect(JSON.stringify(body)).not.toMatch(/upstash|redis|ECONNREFUSED/i);
      expect(saveLeadEnquiry).not.toHaveBeenCalled();
    });

    it("rejects with 503 when the Upstash configuration is missing", async () => {
      vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", undefined);

      const response = await postLead(validEnquiry);

      expect(response.status).toBe(503);
      expect(saveLeadEnquiry).not.toHaveBeenCalled();
    });

    it("rejects with 503 when the client IP cannot be identified", async () => {
      const response = await postLead(validEnquiry, { "x-forwarded-for": CLIENT_IP });

      expect(response.status).toBe(503);
      expect(saveLeadEnquiry).not.toHaveBeenCalled();
      expect(FakeRedis.countAttempts()).toBe(0);
    });

    it("returns a generic 500 when saving fails unexpectedly", async () => {
      vi.mocked(saveLeadEnquiry).mockRejectedValueOnce(new Error("disk full on db-host-1"));

      const response = await postLead(validEnquiry);
      const body = await response.json();

      expect(response.status).toBe(500);
      expect(body.error.code).toBe("INTERNAL_SERVER_ERROR");
      expect(JSON.stringify(body)).not.toContain("db-host-1");
    });
  });
});
