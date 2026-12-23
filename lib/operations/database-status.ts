import "server-only";
import { getDb } from "@/lib/db/mongodb";
import type { DatabaseStatus } from "@/types/operations";

/**
 * Asks the connected MongoDB server what it is, with the read-only `hello`
 * command (no privileges needed). Transactions need a replica set or a
 * sharded cluster.
 */
export async function getDatabaseStatus(): Promise<DatabaseStatus> {
  const db = await getDb();
  const hello = await db.command({ hello: 1 });

  if (hello.msg === "isdbgrid") {
    return { topology: "sharded", replicaSetName: null };
  }
  if (typeof hello.setName === "string") {
    return { topology: "replica-set", replicaSetName: hello.setName };
  }
  return { topology: "standalone", replicaSetName: null };
}

export function supportsTransactions(status: DatabaseStatus): boolean {
  return status.topology === "replica-set" || status.topology === "sharded";
}
