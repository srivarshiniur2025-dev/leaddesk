import { MongoMemoryReplSet } from "mongodb-memory-server";
import { ObjectId, type MongoClient } from "mongodb";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import {
  getJobRunsCollection,
  getLeadsCollection,
  getReadinessRecordsCollection,
  getWebhookJobsCollection,
} from "@/lib/db/collections";
import type { LeadDocument } from "@/types/lead";

const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

/**
 * Starts a real MongoDB server (in memory) for the calling test file, so
 * sorting, regex search, filters, atomic updates and transactions are tested
 * for real. It is a one-member replica set, because MongoDB only supports
 * transactions on replica sets (as Atlas clusters are). The leads and webhook
 * job collections are emptied before every test.
 */
export function setupLeadsTestDatabase(): void {
  let mongo: MongoMemoryReplSet | undefined;

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  }, 120_000);

  afterAll(async () => {
    const cached = globalForMongo._mongoClientPromise;
    delete globalForMongo._mongoClientPromise;
    if (cached) {
      await (await cached).close();
    }
    await mongo?.stop();
  });

  beforeEach(async () => {
    vi.stubEnv("MONGODB_URI", mongo!.getUri());
    vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");
    vi.stubEnv("SESSION_SECRET", "test-session-secret-that-is-at-least-32-chars");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await (await getLeadsCollection()).deleteMany({});
    await (await getWebhookJobsCollection()).deleteMany({});
    await (await getJobRunsCollection()).deleteMany({});
    await (await getReadinessRecordsCollection()).deleteMany({});
  });
}

const BASE_TIME = new Date("2026-03-01T09:00:00Z").getTime();
let sequence = 0;

/** A valid stored lead; each call is created one minute after the previous one. */
export function makeLead(overrides: Partial<Omit<LeadDocument, "_id">> = {}): LeadDocument {
  sequence += 1;
  const createdAt = overrides.createdAt ?? new Date(BASE_TIME + sequence * 60_000);
  const status = overrides.status ?? "new";

  return {
    _id: new ObjectId(),
    name: `Lead ${sequence}`,
    email: `lead${sequence}@example.com`,
    phone: `98${String(sequence).padStart(8, "0")}`,
    company: "Acme Pvt. Ltd.",
    budget: "1l_to_5l",
    message: `Message ${sequence}`,
    source: "website",
    status,
    statusHistory: [{ status, changedAt: createdAt }],
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

export async function seed(...leads: LeadDocument[]): Promise<LeadDocument[]> {
  await (await getLeadsCollection()).insertMany(leads);
  return leads;
}

export async function adminCookie(): Promise<string> {
  return `${SESSION_COOKIE_NAME}=${await createSessionToken()}`;
}
