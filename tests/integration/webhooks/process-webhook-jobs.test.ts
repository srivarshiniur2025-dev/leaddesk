import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { getWebhookJobsCollection } from "@/lib/db/collections";
import { buildLeadQualifiedJob } from "@/lib/webhooks/lead-qualified";
import {
  MAX_WEBHOOK_ATTEMPTS,
  processDueWebhookJobs,
  retryDelayMs,
} from "@/lib/webhooks/process-webhook-jobs";
import type { WebhookJobDocument } from "@/types/webhook";
import { makeLead, setupLeadsTestDatabase } from "../../helpers/leads-database";

setupLeadsTestDatabase();

const MINUTE = 60 * 1000;
const QUALIFIED_AT = new Date("2026-12-22T10:00:00Z");
let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  vi.stubEnv("WEBHOOK_URL", "https://hooks.example.com/leaddesk");
  fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
});

async function queueJob(overrides: Partial<WebhookJobDocument> = {}): Promise<WebhookJobDocument> {
  const job = { ...buildLeadQualifiedJob(makeLead({ status: "qualified" }), QUALIFIED_AT), ...overrides };
  await (await getWebhookJobsCollection()).insertOne(job);
  return job;
}

async function storedJob(job: WebhookJobDocument): Promise<WebhookJobDocument | null> {
  return (await getWebhookJobsCollection()).findOne({ _id: job._id });
}

function processAt(time: Date) {
  return processDueWebhookJobs({ now: () => time });
}

function serverError(): Response {
  return new Response("Something broke", { status: 500, statusText: "Internal Server Error" });
}

describe("webhook delivery", () => {
  it("marks a job delivered when the receiver answers with a 2xx status", async () => {
    const job = await queueJob();
    const now = new Date(QUALIFIED_AT.getTime() + MINUTE);

    const result = await processAt(now);

    expect(result).toEqual({ configured: true, delivered: 1, retrying: 0, failed: 0 });
    expect(await storedJob(job)).toMatchObject({
      status: "delivered",
      attempts: 1,
      deliveredAt: now,
      lastAttemptAt: now,
      lastError: null,
      nextAttemptAt: null,
      lockId: null,
      lockedUntil: null,
    });
  });

  it("sends the stored payload as JSON, with a timeout and without following redirects", async () => {
    const job = await queueJob();

    await processAt(QUALIFIED_AT);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://hooks.example.com/leaddesk");
    expect(JSON.parse(String(init?.body))).toEqual(job.payload);
    expect(init?.redirect).toBe("manual");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("signs the body when WEBHOOK_SIGNING_SECRET is set", async () => {
    const secret = "test-webhook-signing-secret-of-32-chars!";
    vi.stubEnv("WEBHOOK_SIGNING_SECRET", secret);
    await queueJob();

    await processAt(QUALIFIED_AT);

    const init = fetchMock.mock.calls[0]?.[1];
    const expected = createHmac("sha256", secret).update(String(init?.body)).digest("hex");
    expect(new Headers(init?.headers).get("x-leaddesk-signature")).toBe(`sha256=${expected}`);
  });

  it("doesn't send anything before the job is due", async () => {
    await queueJob({ nextAttemptAt: new Date(QUALIFIED_AT.getTime() + 5 * MINUTE) });

    await processAt(QUALIFIED_AT);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("failed deliveries", () => {
    it.each([
      ["an unsuccessful HTTP status", () => Promise.resolve(serverError()), "HTTP 500 Internal Server Error"],
      [
        "a redirect, which is not followed",
        () => Promise.resolve(new Response(null, { status: 302, statusText: "Found" })),
        "HTTP 302 Found (redirects are not followed)",
      ],
      [
        "a network error",
        () => Promise.reject(new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } })),
        "Network error: fetch failed (ENOTFOUND)",
      ],
      [
        "a timeout",
        () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError")),
        "Timed out after 10 seconds",
      ],
    ])("schedules a retry after %s and records the error", async (_case, respond, expectedError) => {
      fetchMock.mockImplementation(respond);
      const job = await queueJob();

      const result = await processAt(QUALIFIED_AT);

      expect(result).toMatchObject({ delivered: 0, retrying: 1, failed: 0 });
      expect(await storedJob(job)).toMatchObject({
        status: "pending",
        attempts: 1,
        lastError: expectedError,
        nextAttemptAt: new Date(QUALIFIED_AT.getTime() + 5 * MINUTE),
        lockId: null,
      });
    });

    it("retries when the job is due again and records the success", async () => {
      fetchMock.mockResolvedValueOnce(serverError());
      const job = await queueJob();
      await processAt(QUALIFIED_AT);

      await processAt(new Date(QUALIFIED_AT.getTime() + 4 * MINUTE));
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await processAt(new Date(QUALIFIED_AT.getTime() + 5 * MINUTE));
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(await storedJob(job)).toMatchObject({ status: "delivered", attempts: 2, lastError: null });
    });

    it("waits twice as long after each failure, then gives up after the maximum number of attempts", async () => {
      fetchMock.mockImplementation(async () => serverError());
      const job = await queueJob();
      let now = QUALIFIED_AT;
      const waits: number[] = [];

      for (let attempt = 1; attempt <= MAX_WEBHOOK_ATTEMPTS; attempt += 1) {
        await processAt(now);
        const stored = await storedJob(job);
        expect(stored?.attempts).toBe(attempt);
        if (stored?.nextAttemptAt) {
          waits.push((stored.nextAttemptAt.getTime() - now.getTime()) / MINUTE);
          now = stored.nextAttemptAt;
        }
      }

      expect(waits).toEqual([5, 10, 20, 40, 80, 160, 320]);
      expect(await storedJob(job)).toMatchObject({
        status: "failed",
        attempts: MAX_WEBHOOK_ATTEMPTS,
        nextAttemptAt: null,
        lastError: "HTTP 500 Internal Server Error",
      });

      await processAt(new Date(now.getTime() + 24 * 60 * MINUTE));
      expect(fetchMock).toHaveBeenCalledTimes(MAX_WEBHOOK_ATTEMPTS);
    });

    it("never waits more than 6 hours between attempts", () => {
      expect(retryDelayMs(1)).toBe(5 * MINUTE);
      expect(retryDelayMs(20)).toBe(6 * 60 * MINUTE);
    });
  });

  describe("configuration", () => {
    it("leaves jobs untouched, without using up attempts, while WEBHOOK_URL is missing", async () => {
      vi.stubEnv("WEBHOOK_URL", undefined);
      const job = await queueJob();

      const result = await processAt(QUALIFIED_AT);

      expect(result.configured).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(await storedJob(job)).toMatchObject({ status: "pending", attempts: 0 });
    });

    it.each([
      ["not a URL", "development", "not a url"],
      ["not http(s)", "development", "ftp://hooks.example.com"],
      ["plain http in production", "production", "http://hooks.example.com"],
    ])("treats a WEBHOOK_URL that is %s as not configured", async (_case, nodeEnv, url) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("WEBHOOK_URL", url);
      await queueJob();

      expect((await processAt(QUALIFIED_AT)).configured).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("concurrency and crashes", () => {
    it("sends a job once even when two workers run at the same moment", async () => {
      fetchMock.mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return new Response(null, { status: 200 });
      });
      const job = await queueJob();

      const results = await Promise.all([processAt(QUALIFIED_AT), processAt(QUALIFIED_AT)]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(results.reduce((sum, result) => sum + result.delivered, 0)).toBe(1);
      expect(await storedJob(job)).toMatchObject({ status: "delivered", attempts: 1 });
    });

    it("doesn't touch a job another worker is sending right now", async () => {
      await queueJob({
        status: "processing",
        attempts: 1,
        lockId: "another-worker",
        lockedUntil: new Date(QUALIFIED_AT.getTime() + MINUTE),
      });

      await processAt(QUALIFIED_AT);

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("takes over a job whose worker stopped, once its claim has expired", async () => {
      const job = await queueJob({
        status: "processing",
        attempts: 1,
        lockId: "crashed-worker",
        lockedUntil: QUALIFIED_AT,
      });

      await processAt(new Date(QUALIFIED_AT.getTime() + MINUTE));

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(await storedJob(job)).toMatchObject({ status: "delivered", attempts: 2 });
    });

    it("fails a job whose final attempt never finished, instead of sending it again", async () => {
      const job = await queueJob({
        status: "processing",
        attempts: MAX_WEBHOOK_ATTEMPTS,
        lockId: "crashed-worker",
        lockedUntil: QUALIFIED_AT,
      });

      const result = await processAt(new Date(QUALIFIED_AT.getTime() + MINUTE));

      expect(result.failed).toBe(1);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(await storedJob(job)).toMatchObject({
        status: "failed",
        lastError: "The last delivery attempt did not finish (the worker stopped or timed out)",
      });
    });
  });

  it("delivers several due jobs in one run, oldest first", async () => {
    const later = await queueJob({ nextAttemptAt: new Date(QUALIFIED_AT.getTime() + MINUTE) });
    const earlier = await queueJob();

    const result = await processAt(new Date(QUALIFIED_AT.getTime() + 2 * MINUTE));

    expect(result.delivered).toBe(2);
    const sentEventIds = fetchMock.mock.calls.map((call) => JSON.parse(String(call[1]?.body)).eventId);
    expect(sentEventIds).toEqual([earlier.payload.eventId, later.payload.eventId]);
  });
});
