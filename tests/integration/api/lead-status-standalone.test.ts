import { MongoMemoryServer } from "mongodb-memory-server";
import type { MongoClient } from "mongodb";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as patchLead } from "@/app/api/leads/[id]/route";
import { getLeadsCollection, getWebhookJobsCollection } from "@/lib/db/collections";
import { adminCookie, makeLead, seed } from "../../helpers/leads-database";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));

// A standalone server, unlike the replica set the other tests use: MongoDB
// refuses transactions here, so this shows what happens when MONGODB_URI
// points to one by mistake.
const globalForMongo = globalThis as typeof globalThis & { _mongoClientPromise?: Promise<MongoClient> };
let mongo: MongoMemoryServer | undefined;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
}, 120_000);

async function closeCachedClient(): Promise<void> {
  const cached = globalForMongo._mongoClientPromise;
  delete globalForMongo._mongoClientPromise;
  if (cached) await (await cached).close();
}

afterAll(async () => {
  await closeCachedClient();
  await mongo?.stop();
});

beforeEach(() => {
  vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");
  vi.stubEnv("SESSION_SECRET", "test-session-secret-that-is-at-least-32-chars");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("status changes on a standalone MongoDB server", () => {
  // The driver reports the problem differently depending on retryWrites.
  it.each(["", "?retryWrites=false"])("are refused with 503 and change nothing (URI options %j)", async (options) => {
    await closeCachedClient();
    vi.stubEnv("MONGODB_URI", `${mongo!.getUri()}${options}`);
    await (await getLeadsCollection()).deleteMany({});
    await (await getWebhookJobsCollection()).deleteMany({});
    const [lead] = await seed(makeLead({ status: "contacted" }));
    const id = lead._id.toHexString();

    const response = await patchLead(
      new NextRequest(`http://localhost/api/leads/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: await adminCookie() },
        body: JSON.stringify({ status: "qualified" }),
      }),
      { params: Promise.resolve({ id }) },
    );

    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toMatch(/replica|mongo/i);
    expect((await (await getLeadsCollection()).findOne({ _id: lead._id }))?.status).toBe("contacted");
    expect(await (await getWebhookJobsCollection()).countDocuments()).toBe(0);
    expect(vi.mocked(console.error)).toHaveBeenCalledWith(expect.stringContaining("need a replica set"));
  });
});
