import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { GET as runWebhookCron } from "@/app/api/cron/webhooks/route";
import { POST as retryJob } from "@/app/api/webhook-jobs/[id]/retry/route";
import { GET as getJob } from "@/app/api/webhook-jobs/[id]/route";
import { POST as retryAllFailed } from "@/app/api/webhook-jobs/retry-failed/route";
import { GET as listJobs } from "@/app/api/webhook-jobs/route";
import { getWebhookJobsCollection } from "@/lib/db/collections";
import { buildLeadQualifiedJob } from "@/lib/webhooks/lead-qualified";
import type { WebhookJob, WebhookJobDocument } from "@/types/webhook";
import { adminCookie, makeLead, setupLeadsTestDatabase } from "../../helpers/leads-database";

const { afterResponseTasks } = vi.hoisted(() => ({ afterResponseTasks: [] as (() => unknown)[] }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => unknown) => {
    afterResponseTasks.push(task);
  },
}));

setupLeadsTestDatabase();

const CRON_SECRET = "test-cron-secret-0123456789";
let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  afterResponseTasks.length = 0;
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  vi.stubEnv("WEBHOOK_URL", "https://hooks.example.com/leaddesk");
  fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

async function queueJob(overrides: Partial<WebhookJobDocument> = {}): Promise<WebhookJobDocument> {
  const job = { ...buildLeadQualifiedJob(makeLead({ status: "qualified" }), new Date()), ...overrides };
  await (await getWebhookJobsCollection()).insertOne(job);
  return job;
}

function failedJob(): Partial<WebhookJobDocument> {
  return { status: "failed", attempts: 8, nextAttemptAt: null, lastError: "HTTP 503 Service Unavailable" };
}

describe("GET /api/cron/webhooks", () => {
  function callCron(authorization?: string) {
    const headers: Record<string, string> = authorization ? { authorization } : {};
    return runWebhookCron(new Request("http://localhost/api/cron/webhooks", { headers }));
  }

  it.each([undefined, "Bearer wrong-secret-0123456789"])(
    "rejects authorization %j with 401 and sends nothing",
    async (authorization) => {
      await queueJob();

      const response = await callCron(authorization);

      expect(response.status).toBe(401);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("delivers due jobs and reports what happened", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await queueJob();
    await queueJob();

    const response = await callCron(`Bearer ${CRON_SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: { delivered: 1, retrying: 1, failed: 0 } });
  });

  it("doesn't accept an admin session instead of the cron secret", async () => {
    await queueJob();

    const response = await runWebhookCron(
      new Request("http://localhost/api/cron/webhooks", { headers: { cookie: await adminCookie() } }),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 503 while WEBHOOK_URL isn't configured, so the scheduled run shows as failed", async () => {
    vi.stubEnv("WEBHOOK_URL", undefined);
    await queueJob();

    const response = await callCron(`Bearer ${CRON_SECRET}`);

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/webhook-jobs", () => {
  async function requestJobs(query = "", { authenticated = true } = {}) {
    const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
    const response = await listJobs(new NextRequest(`http://localhost/api/webhook-jobs${query}`, { headers }));
    return { status: response.status, body: await response.json() };
  }

  it("rejects requests without an admin session", async () => {
    await queueJob(failedJob());

    const { status, body } = await requestJobs("?status=failed", { authenticated: false });

    expect(status).toBe(401);
    expect(body.data).toBeUndefined();
  });

  it("lists failed jobs with their attempts and last error, without internal fields", async () => {
    const failed = await queueJob(failedJob());
    await queueJob({ status: "delivered", attempts: 1, deliveredAt: new Date() });

    const { status, body } = await requestJobs("?status=failed");

    expect(status).toBe(200);
    const jobs: WebhookJob[] = body.data.jobs;
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      id: failed._id.toHexString(),
      event: "lead.qualified",
      leadId: failed.leadId.toHexString(),
      status: "failed",
      attempts: 8,
      maxAttempts: 8,
      lastError: "HTTP 503 Service Unavailable",
      payload: failed.payload,
    });
    expect(jobs[0]).not.toHaveProperty("lockId");
    expect(jobs[0]).not.toHaveProperty("_id");
  });

  it("lists every job, newest first, when no status is given", async () => {
    const older = await queueJob({ createdAt: new Date("2026-12-01T00:00:00Z") });
    const newer = await queueJob({ createdAt: new Date("2026-12-02T00:00:00Z") });

    const { body } = await requestJobs();

    expect(body.data.jobs.map((job: WebhookJob) => job.id)).toEqual([
      newer._id.toHexString(),
      older._id.toHexString(),
    ]);
  });

  it("counts the jobs in every state, whatever the filter", async () => {
    await queueJob(failedJob());
    await queueJob(failedJob());
    await queueJob({ status: "delivered", attempts: 1, deliveredAt: new Date() });
    await queueJob();

    const { body } = await requestJobs("?status=delivered");

    expect(body.data.jobs).toHaveLength(1);
    expect(body.data.counts).toEqual({ pending: 1, processing: 0, delivered: 1, failed: 2 });
  });

  it("lists only one lead's jobs when leadId is given, with each job's eventId", async () => {
    const mine = await queueJob();
    await queueJob();

    const { body } = await requestJobs(`?leadId=${mine.leadId.toHexString()}`);

    expect(body.data.jobs).toEqual([
      expect.objectContaining({ id: mine._id.toHexString(), eventId: mine.payload.eventId }),
    ]);
  });

  it.each([
    "?status=broken",
    "?limit=0",
    "?limit=101",
    "?status[$ne]=failed",
    "?status=failed&status=pending",
    "?leadId=not-an-id",
    "?leadId[$ne]=x",
  ])("rejects the query %s with 400", async (query) => {
    expect((await requestJobs(query)).status).toBe(400);
  });

  it("doesn't accept the cron secret instead of an admin session", async () => {
    const response = await listJobs(
      new NextRequest("http://localhost/api/webhook-jobs", { headers: { authorization: `Bearer ${CRON_SECRET}` } }),
    );

    expect(response.status).toBe(401);
  });
});

describe("GET /api/webhook-jobs/[id]", () => {
  async function requestJob(id: string, { authenticated = true } = {}) {
    const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
    const response = await getJob(new NextRequest(`http://localhost/api/webhook-jobs/${id}`, { headers }), {
      params: Promise.resolve({ id }),
    });
    return { status: response.status, body: await response.json() };
  }

  it("returns one job by its id, which is also its eventId", async () => {
    const job = await queueJob(failedJob());

    const { status, body } = await requestJob(job.payload.eventId);

    expect(status).toBe(200);
    expect(body.data.job).toMatchObject({
      id: job._id.toHexString(),
      eventId: job.payload.eventId,
      status: "failed",
      lastError: "HTTP 503 Service Unavailable",
    });
    expect(body.data.job).not.toHaveProperty("lockId");
  });

  it("answers 401 without a session, 404 for an unknown job and 400 for an invalid id", async () => {
    const job = await queueJob();

    const unauthenticated = await requestJob(job._id.toHexString(), { authenticated: false });
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.data).toBeUndefined();
    expect((await requestJob(new ObjectId().toHexString())).status).toBe(404);
    expect((await requestJob("not-an-id")).status).toBe(400);
  });
});

describe("POST /api/webhook-jobs/retry-failed", () => {
  async function requestRetryAll({ authenticated = true, headers = {} as Record<string, string> } = {}) {
    const response = await retryAllFailed(
      new NextRequest("http://localhost/api/webhook-jobs/retry-failed", {
        method: "POST",
        headers: { ...(authenticated ? { cookie: await adminCookie() } : {}), ...headers },
      }),
    );
    return { status: response.status, body: await response.json() };
  }

  it("requeues every failed job, leaves the others alone and sends them after the response", async () => {
    const failedA = await queueJob(failedJob());
    const failedB = await queueJob(failedJob());
    const delivered = await queueJob({ status: "delivered", attempts: 1, deliveredAt: new Date() });

    const { status, body } = await requestRetryAll();

    expect(status).toBe(200);
    expect(body.data).toEqual({ requeued: 2 });
    expect(fetchMock).not.toHaveBeenCalled();

    for (const task of afterResponseTasks.splice(0)) await task();

    const jobs = await getWebhookJobsCollection();
    expect(await jobs.findOne({ _id: failedA._id })).toMatchObject({ status: "delivered", attempts: 1 });
    expect(await jobs.findOne({ _id: failedB._id })).toMatchObject({ status: "delivered", attempts: 1 });
    expect(await jobs.findOne({ _id: delivered._id })).toMatchObject({ status: "delivered", attempts: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does nothing when no job has failed", async () => {
    await queueJob();

    const { body } = await requestRetryAll();

    expect(body.data).toEqual({ requeued: 0 });
    expect(afterResponseTasks).toHaveLength(0);
  });

  it("refuses unauthenticated and cross-site requests without changing any job", async () => {
    const job = await queueJob(failedJob());

    expect((await requestRetryAll({ authenticated: false })).status).toBe(401);
    expect((await requestRetryAll({ headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    expect((await (await getWebhookJobsCollection()).findOne({ _id: job._id }))?.status).toBe("failed");
  });
});

describe("POST /api/webhook-jobs/[id]/retry", () => {
  async function requestRetry(id: string, { authenticated = true, headers = {} as Record<string, string> } = {}) {
    const response = await retryJob(
      new NextRequest(`http://localhost/api/webhook-jobs/${id}/retry`, {
        method: "POST",
        headers: { ...(authenticated ? { cookie: await adminCookie() } : {}), ...headers },
      }),
      { params: Promise.resolve({ id }) },
    );
    return { status: response.status, body: await response.json() };
  }

  it("gives a failed job a fresh set of attempts and sends it after the response", async () => {
    const job = await queueJob(failedJob());

    const { status, body } = await requestRetry(job._id.toHexString());

    expect(status).toBe(200);
    expect(body.data.job).toMatchObject({ status: "pending", attempts: 0 });
    expect(fetchMock).not.toHaveBeenCalled();

    for (const task of afterResponseTasks.splice(0)) await task();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const stored = await (await getWebhookJobsCollection()).findOne({ _id: job._id });
    expect(stored).toMatchObject({ status: "delivered", attempts: 1 });
  });

  it("resends the same event, with the same eventId, so the receiver can recognise a repeat", async () => {
    const job = await queueJob(failedJob());

    await requestRetry(job._id.toHexString());
    for (const task of afterResponseTasks.splice(0)) await task();

    const init = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body))).toEqual(job.payload);
    expect(new Headers(init?.headers).get("x-leaddesk-event-id")).toBe(job.payload.eventId);
  });

  it("refuses unauthenticated and cross-site requests without changing the job", async () => {
    const job = await queueJob(failedJob());
    const id = job._id.toHexString();

    expect((await requestRetry(id, { authenticated: false })).status).toBe(401);
    expect((await requestRetry(id, { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    expect((await (await getWebhookJobsCollection()).findOne({ _id: job._id }))?.status).toBe("failed");
  });

  it("answers 409 for a job that hasn't failed, 404 for an unknown job and 400 for an invalid id", async () => {
    const delivered = await queueJob({ status: "delivered", attempts: 1 });

    expect((await requestRetry(delivered._id.toHexString())).status).toBe(409);
    expect((await requestRetry(new ObjectId().toHexString())).status).toBe(404);
    expect((await requestRetry("not-an-id")).status).toBe(400);
    expect(afterResponseTasks).toHaveLength(0);
  });
});
