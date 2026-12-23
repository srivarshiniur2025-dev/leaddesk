import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { PATCH as patchLead } from "@/app/api/leads/[id]/route";
import { COLLECTIONS, getLeadsCollection, getWebhookJobsCollection } from "@/lib/db/collections";
import { getDb } from "@/lib/db/mongodb";
import type { LeadStatus } from "@/types/lead";
import type { WebhookJobDocument } from "@/types/webhook";
import { adminCookie, makeLead, seed, setupLeadsTestDatabase } from "../../helpers/leads-database";

// Collects the work the route schedules with `after`, so a test can check
// what happened before the response and then run it, as Next.js would once
// the response has been sent.
const { afterResponseTasks } = vi.hoisted(() => ({ afterResponseTasks: [] as (() => unknown)[] }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => unknown) => {
    afterResponseTasks.push(task);
  },
}));

setupLeadsTestDatabase();

const WEBHOOK_URL = "https://hooks.example.com/leaddesk";
let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  afterResponseTasks.length = 0;
  vi.stubEnv("WEBHOOK_URL", WEBHOOK_URL);
  fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

async function runAfterResponseTasks(): Promise<void> {
  for (const task of afterResponseTasks.splice(0)) {
    await task();
  }
}

async function changeStatus(id: string, status: LeadStatus) {
  const response = await patchLead(
    new NextRequest(`http://localhost/api/leads/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: await adminCookie() },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id }) },
  );
  expect(response.status).toBe(200);
  return (await response.json()).data as { changed: boolean };
}

async function storedJobs(): Promise<WebhookJobDocument[]> {
  return (await getWebhookJobsCollection()).find().sort({ createdAt: 1, _id: 1 }).toArray();
}

function sentBody(callIndex = 0): Record<string, unknown> {
  const init = fetchMock.mock.calls[callIndex]?.[1];
  return JSON.parse(String(init?.body));
}

describe("lead.qualified webhook", () => {
  it("is queued when a lead becomes qualified and sent only after the response", async () => {
    const [lead] = await seed(makeLead({ status: "contacted" }));

    const { changed } = await changeStatus(lead._id.toHexString(), "qualified");

    expect(changed).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    const [job] = await storedJobs();
    expect(job).toMatchObject({ event: "lead.qualified", status: "pending", attempts: 0 });

    await runAfterResponseTasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(WEBHOOK_URL);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    const [delivered] = await storedJobs();
    expect(delivered).toMatchObject({ status: "delivered", attempts: 1, lastError: null });
    expect(delivered?.deliveredAt).toBeInstanceOf(Date);
  });

  it("sends the lead's details, the event name and when the lead became qualified", async () => {
    const [lead] = await seed(
      makeLead({ name: "Asha Rao", email: "asha@example.com", company: "Acme Pvt. Ltd.", budget: "5l_to_10l" }),
    );

    await changeStatus(lead._id.toHexString(), "qualified");
    await runAfterResponseTasks();

    const [job] = await storedJobs();
    const storedLead = await (await getLeadsCollection()).findOne({ _id: lead._id });
    expect(sentBody()).toEqual({
      event: "lead.qualified",
      eventId: job?._id.toHexString(),
      leadId: lead._id.toHexString(),
      name: "Asha Rao",
      email: "asha@example.com",
      company: "Acme Pvt. Ltd.",
      budget: "5l_to_10l",
      status: "qualified",
      timestamp: storedLead?.statusHistory.at(-1)?.changedAt.toISOString(),
    });
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("x-leaddesk-event-id")).toBe(
      job?._id.toHexString(),
    );
  });

  it("is not queued again when the lead is already qualified", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();
    await changeStatus(id, "qualified");
    await runAfterResponseTasks();

    const { changed } = await changeStatus(id, "qualified");
    await runAfterResponseTasks();

    expect(changed).toBe(false);
    expect(await storedJobs()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each<LeadStatus>(["contacted", "lost"])("is not queued for a change to %s", async (status) => {
    const [lead] = await seed(makeLead());

    await changeStatus(lead._id.toHexString(), status);
    await runAfterResponseTasks();

    expect(await storedJobs()).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is queued exactly once when the same change arrives several times at once", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();

    const results = await Promise.all(Array.from({ length: 5 }, () => changeStatus(id, "qualified")));
    await runAfterResponseTasks();

    expect(results.filter((result) => result.changed)).toHaveLength(1);
    expect(await storedJobs()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is queued again each time the lead becomes qualified after leaving that status", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();

    await changeStatus(id, "qualified");
    await changeStatus(id, "contacted");
    await changeStatus(id, "qualified");

    const jobs = await storedJobs();
    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.payload.eventId).not.toBe(jobs[1]?.payload.eventId);
  });

  it("gives every event its own eventId, equal to the job id and sent in the header", async () => {
    const leads = await seed(makeLead(), makeLead(), makeLead());

    for (const lead of leads) await changeStatus(lead._id.toHexString(), "qualified");
    await runAfterResponseTasks();

    const jobs = await storedJobs();
    const eventIds = jobs.map((job) => job.payload.eventId);
    expect(new Set(eventIds).size).toBe(3);
    expect(eventIds).toEqual(jobs.map((job) => job._id.toHexString()));
    const sentIds = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).eventId);
    const headerIds = fetchMock.mock.calls.map(([, init]) => new Headers(init?.headers).get("x-leaddesk-event-id"));
    expect(sentIds.toSorted()).toEqual(eventIds.toSorted());
    expect(headerIds).toEqual(sentIds);
  });

  it("rolls the status change back when the webhook job can't be saved", async () => {
    const [lead] = await seed(makeLead({ status: "contacted" }));
    const db = await getDb();
    // Make every insert into the outbox fail, as a database error would.
    await db.command({ collMod: COLLECTIONS.webhookJobs, validator: { event: "never-matches" } });

    try {
      const response = await patchLead(
        new NextRequest(`http://localhost/api/leads/${lead._id.toHexString()}`, {
          method: "PATCH",
          headers: { "content-type": "application/json", cookie: await adminCookie() },
          body: JSON.stringify({ status: "qualified" }),
        }),
        { params: Promise.resolve({ id: lead._id.toHexString() }) },
      );

      expect(response.status).toBe(500);
      const stored = await (await getLeadsCollection()).findOne({ _id: lead._id });
      expect(stored?.status).toBe("contacted");
      expect(stored?.statusHistory).toEqual(lead.statusHistory);
      expect(stored?.updatedAt).toEqual(lead.updatedAt);
      expect(await storedJobs()).toHaveLength(0);
      expect(afterResponseTasks).toHaveLength(0);
    } finally {
      await db.command({ collMod: COLLECTIONS.webhookJobs, validator: {} });
    }
  });

  it("doesn't affect the status change when the receiver is down; the job waits for a retry", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }));
    const [lead] = await seed(makeLead());

    const { changed } = await changeStatus(lead._id.toHexString(), "qualified");
    await runAfterResponseTasks();

    expect(changed).toBe(true);
    expect((await (await getLeadsCollection()).findOne({ _id: lead._id }))?.status).toBe("qualified");
    const [job] = await storedJobs();
    expect(job).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "Network error: fetch failed (ECONNREFUSED)",
    });
    expect(job?.nextAttemptAt?.getTime()).toBeGreaterThan(Date.now());
  });
});
