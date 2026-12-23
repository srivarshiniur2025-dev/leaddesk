import "server-only";
import { MongoClient, type Db } from "mongodb";
import { getDatabaseEnv } from "@/lib/config/env";

// `next dev` re-evaluates modules on every hot reload, which would otherwise
// open a new connection pool each time. `globalThis` survives reloads, so the
// cached promise gives one shared pool per server process.
const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

function connect(): Promise<MongoClient> {
  const { MONGODB_URI } = getDatabaseEnv();

  const client = new MongoClient(MONGODB_URI, {
    appName: "leaddesk",
    serverSelectionTimeoutMS: 10_000,
  });

  return client.connect().catch((error: unknown) => {
    // A cached rejected promise would make every later request fail too,
    // so clear it and let the next call retry.
    globalForMongo._mongoClientPromise = undefined;
    throw error;
  });
}

export function getMongoClient(): Promise<MongoClient> {
  globalForMongo._mongoClientPromise ??= connect();
  return globalForMongo._mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(getDatabaseEnv().MONGODB_DB_NAME);
}
