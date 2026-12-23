import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mongoMocks = vi.hoisted(() => ({
  constructed: vi.fn(),
  connect: vi.fn(),
}));

vi.mock("mongodb", () => ({
  MongoClient: class {
    constructor(uri: string) {
      mongoMocks.constructed(uri);
    }

    connect() {
      return mongoMocks.connect(this);
    }

    db(name: string) {
      return { databaseName: name };
    }
  },
}));

const globalForMongo = globalThis as { _mongoClientPromise?: unknown };

describe("MongoDB connection utility", () => {
  beforeEach(() => {
    vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017");
    vi.stubEnv("MONGODB_DB_NAME", "leaddesk_test");
    mongoMocks.connect.mockImplementation(async (client: unknown) => client);
  });

  afterEach(() => {
    delete globalForMongo._mongoClientPromise;
    mongoMocks.constructed.mockReset();
    mongoMocks.connect.mockReset();
    vi.resetModules();
  });

  it("creates one client and reuses it across calls", async () => {
    const { getMongoClient } = await import("@/lib/db/mongodb");

    const [first, second] = await Promise.all([
      getMongoClient(),
      getMongoClient(),
    ]);

    expect(first).toBe(second);
    expect(mongoMocks.constructed).toHaveBeenCalledTimes(1);
  });

  it("reuses the client when the module is re-evaluated, as on a hot reload", async () => {
    const firstLoad = await import("@/lib/db/mongodb");
    const first = await firstLoad.getMongoClient();

    vi.resetModules();
    const secondLoad = await import("@/lib/db/mongodb");
    const second = await secondLoad.getMongoClient();

    expect(secondLoad).not.toBe(firstLoad);
    expect(second).toBe(first);
    expect(mongoMocks.constructed).toHaveBeenCalledTimes(1);
  });

  it("retries on the next call after a failed connection", async () => {
    mongoMocks.connect.mockRejectedValueOnce(new Error("network down"));
    const { getMongoClient } = await import("@/lib/db/mongodb");

    await expect(getMongoClient()).rejects.toThrow("network down");
    await expect(getMongoClient()).resolves.toBeDefined();
    expect(mongoMocks.constructed).toHaveBeenCalledTimes(2);
  });

  it("returns the database named in MONGODB_DB_NAME", async () => {
    const { getDb } = await import("@/lib/db/mongodb");

    await expect(getDb()).resolves.toEqual({ databaseName: "leaddesk_test" });
  });
});
