import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { GET as runDailyCron } from "@/app/api/cron/daily/route";
import { GET as runWebhookCron } from "@/app/api/cron/webhooks/route";
import { POST as runHealthCheckRoute } from "@/app/api/operations/health-check/route";
import { PUT as updateReadiness } from "@/app/api/operations/readiness/[item]/route";
import { GET as getOverview } from "@/app/api/operations/route";
import { getJobRunsCollection, getWebhookJobsCollection } from "@/lib/db/collections";
import { buildLeadQualifiedJob } from "@/lib/webhooks/lead-qualified";
import type { HealthCheckReport, OperationsOverview } from "@/types/operations";
import { FakeRedis } from "../../mocks/fake-upstash-redis";
import { adminCookie, makeLead, setupLeadsTestDatabase } from "../../helpers/leads-database";

vi.mock("@upstash/redis", async () => {
  const { FakeRedis: Fake } = await import("../../mocks/fake-upstash-redis");
  return { Redis: Fake };
});

setupLeadsTestDatabase();

const CRON_SECRET = "test-cron-secret-0123456789";
const WEBHOOK_URL = "https://hooks.example.com/private-path";
let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  FakeRedis.reset();
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  vi.stubEnv("WEBHOOK_URL", WEBHOOK_URL);
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", undefined);
  vi.spyOn(console, "info").mockImplementation(() => {});
  fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

async function overview({ authenticated = true } = {}) {
  const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
  const response = await getOverview(new NextRequest("http://localhost/api/operations", { headers }));
  const text = await response.text();
  return { status: response.status, body: JSON.parse(text), text };
}

function callCron(
  route: (request: Request) => Promise<Response>,
  path: string,
  { scheduler = false, secret = CRON_SECRET } = {},
) {
  return route(
    new Request(`http://localhost${path}`, {
      headers: { authorization: `Bearer ${secret}`, ...(scheduler ? { "user-agent": "vercel-cron/1.0" } : {}) },
    }),
  );
}

async function healthCheck({ authenticated = true } = {}) {
  const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
  const response = await runHealthCheckRoute(
    new NextRequest("http://localhost/api/operations/health-check", { method: "POST", headers }),
  );
  return { status: response.status, body: await response.json() };
}

async function recordReadiness(item: string, body: unknown, { authenticated = true } = {}) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(authenticated ? { cookie: await adminCookie() } : {}),
  };
  const response = await updateReadiness(
    new NextRequest(`http://localhost/api/operations/readiness/${item}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ item }) },
  );
  return { status: response.status, body: await response.json() };
}

describe("GET /api/operations", () => {
  it("requires an admin session", async () => {
    expect((await overview({ authenticated: false })).status).toBe(401);
  });

  it("starts with nothing verified and no secrets in the response", async () => {
    const { status, body, text } = await overview();
    const data: OperationsOverview = body.data;

    expect(status).toBe(200);
    expect(data.deployment).toEqual({ environment: "local", commit: null, branch: null });
    expect(data.database.topology).toBe("replica-set");
    expect(data.automations["daily-summary"]).toMatchObject({ lastRun: null, lastScheduledRun: null });
    expect(data.webhooks).toMatchObject({ configured: true, counts: { pending: 0, processing: 0, delivered: 0, failed: 0 } });
    expect(data.limitations.find((item) => item.id === "cron-verification")?.status).toBe("open");
    expect(data.limitations.find((item) => item.id === "mongo-replica")?.status).toBe("resolved");
    expect(data.readiness.find((item) => item.id === "application-deployed")?.state).toBe("not_checked");
    expect(data.readiness.find((item) => item.id === "daily-cron")?.state).toBe("not_checked");
    expect(data.readiness.every((item) => item.state !== "verified")).toBe(true);

    for (const secret of [CRON_SECRET, WEBHOOK_URL, "test-token", "private-path"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("records manual runs and scheduled runs separately", async () => {
    await callCron(runDailyCron, "/api/cron/daily");
    await callCron(runWebhookCron, "/api/cron/webhooks");

    let data: OperationsOverview = (await overview()).body.data;
    expect(data.automations["daily-summary"].lastRun).toMatchObject({ trigger: "manual", outcome: "succeeded" });
    expect(data.automations["daily-summary"].lastScheduledRun).toBeNull();
    expect(data.readiness.find((item) => item.id === "daily-cron")?.state).toBe("in_progress");

    vi.stubEnv("VERCEL_ENV", "production");
    await callCron(runDailyCron, "/api/cron/daily", { scheduler: true });

    data = (await overview()).body.data;
    expect(data.automations["daily-summary"].lastScheduledRun).toMatchObject({
      trigger: "scheduler",
      outcome: "succeeded",
      environment: "production",
    });
    expect(data.limitations.find((item) => item.id === "cron-verification")?.status).toBe("resolved");
    expect(data.readiness.find((item) => item.id === "daily-cron")?.state).toBe("verified");
    expect(data.deployment.environment).toBe("production");
    expect(data.readiness.find((item) => item.id === "application-deployed")?.state).toBe("verified");
  });

  it("doesn't record calls that fail the cron secret check", async () => {
    await callCron(runDailyCron, "/api/cron/daily", { secret: "wrong-secret-0123456789" });

    expect(await (await getJobRunsCollection()).countDocuments()).toBe(0);
  });

  it("shows failed webhook jobs and counts from the outbox", async () => {
    const job = {
      ...buildLeadQualifiedJob(makeLead({ status: "qualified" }), new Date()),
      status: "failed" as const,
      attempts: 8,
      nextAttemptAt: null,
      lastError: "HTTP 503 Service Unavailable",
    };
    await (await getWebhookJobsCollection()).insertOne(job);

    const data: OperationsOverview = (await overview()).body.data;

    expect(data.webhooks.counts.failed).toBe(1);
    expect(data.webhooks.recentFailed).toEqual([
      expect.objectContaining({ id: job._id.toHexString(), eventId: job.payload.eventId, lastError: job.lastError }),
    ]);
    expect(data.readiness.find((item) => item.id === "webhook-delivery")?.state).toBe("blocked");
  });

  it("verifies webhook delivery and retry only after a retried delivery", async () => {
    const jobs = await getWebhookJobsCollection();
    await jobs.insertOne({
      ...buildLeadQualifiedJob(makeLead({ status: "qualified" }), new Date()),
      _id: new ObjectId(),
      status: "delivered",
      attempts: 1,
      nextAttemptAt: null,
      deliveredAt: new Date(),
    });
    expect(((await overview()).body.data as OperationsOverview).readiness.find((i) => i.id === "webhook-delivery")?.state).toBe(
      "in_progress",
    );

    await jobs.insertOne({
      ...buildLeadQualifiedJob(makeLead({ status: "qualified" }), new Date()),
      status: "delivered",
      attempts: 3,
      nextAttemptAt: null,
      deliveredAt: new Date(),
    });
    expect(((await overview()).body.data as OperationsOverview).readiness.find((i) => i.id === "webhook-delivery")?.state).toBe(
      "verified",
    );
  });
});

describe("POST /api/operations/health-check", () => {
  it("requires an admin session", async () => {
    expect((await healthCheck({ authenticated: false })).status).toBe(401);
  });

  it("reports real outcomes for each read-only check", async () => {
    const { status, body } = await healthCheck();
    const report: HealthCheckReport = body.data;

    expect(status).toBe(200);
    expect(report.status).toBe("pass");
    expect(report.checks.map((check) => [check.id, check.status])).toEqual([
      ["database", "pass"],
      ["database-topology", "pass"],
      ["rate-limit-store", "pass"],
      ["session-config", "pass"],
      ["cron-config", "pass"],
      ["webhook-config", "pass"],
      ["webhook-backlog", "pass"],
    ]);
    expect(JSON.stringify(body)).not.toContain(CRON_SECRET);
  });

  it("reports failures instead of pretending the checks passed", async () => {
    vi.stubEnv("CRON_SECRET", undefined);
    vi.stubEnv("WEBHOOK_URL", "not a url");
    FakeRedis.failWith(new Error("redis down"));

    const report: HealthCheckReport = (await healthCheck()).body.data;
    const byId = Object.fromEntries(report.checks.map((check) => [check.id, check]));

    expect(report.status).toBe("fail");
    expect(byId["cron-config"]).toMatchObject({ status: "fail" });
    expect(byId["webhook-config"]).toMatchObject({ status: "fail" });
    expect(byId["rate-limit-store"]).toMatchObject({ status: "fail" });
    expect(byId["database"]).toMatchObject({ status: "pass" });
  });
});

describe("PUT /api/operations/readiness/[item]", () => {
  it("records a manual check and shows it in the overview", async () => {
    const { status } = await recordReadiness("admin-login", {
      state: "verified",
      note: "Signed in locally with the admin password",
    });

    expect(status).toBe(200);
    const item = ((await overview()).body.data as OperationsOverview).readiness.find((i) => i.id === "admin-login");
    expect(item).toMatchObject({
      state: "verified",
      evidence: "Signed in locally with the admin password",
      recordedIn: "local",
      source: "manual",
    });
  });

  it("requires a note to mark an item verified or blocked", async () => {
    expect((await recordReadiness("csv-export", { state: "verified" })).status).toBe(400);
    expect((await recordReadiness("csv-export", { state: "blocked", note: "  " })).status).toBe(400);
    expect((await recordReadiness("csv-export", { state: "in_progress" })).status).toBe(200);
  });

  it("refuses automatic items, unknown items, invalid bodies and unauthenticated requests", async () => {
    expect((await recordReadiness("daily-cron", { state: "verified", note: "trust me" })).status).toBe(409);
    expect((await recordReadiness("no-such-item", { state: "verified", note: "x" })).status).toBe(404);
    expect((await recordReadiness("admin-login", { state: "done", note: "x" })).status).toBe(400);
    expect((await recordReadiness("admin-login", { state: "verified", note: "x", extra: 1 })).status).toBe(400);
    expect((await recordReadiness("admin-login", { state: "verified", note: "x" }, { authenticated: false })).status).toBe(401);
    expect(((await overview()).body.data as OperationsOverview).readiness.find((i) => i.id === "daily-cron")?.state).toBe(
      "not_checked",
    );
  });
});
