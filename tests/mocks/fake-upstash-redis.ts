/**
 * In-memory stand-in for the parts of `@upstash/redis` the rate limiter uses.
 * Implements real Redis semantics for sorted sets and key expiry, using
 * Date.now() so tests can move time forward with fake timers.
 * State is shared across instances, like a real Redis server.
 */

interface SortedSetEntry {
  members: Map<string, number>;
  expiresAt: number | null;
}

const store = new Map<string, SortedSetEntry>();
let failure: Error | null = null;

function liveEntry(key: string): SortedSetEntry | undefined {
  const entry = store.get(key);
  if (entry && entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
    store.delete(key);
    return undefined;
  }
  return entry;
}

function sortedMembers(entry: SortedSetEntry | undefined): Array<[string, number]> {
  return [...(entry?.members ?? new Map<string, number>())].sort(
    (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]),
  );
}

class FakeTransaction {
  private readonly commands: Array<() => unknown> = [];

  zremrangebyscore(key: string, min: number, max: number) {
    this.commands.push(() => {
      const entry = liveEntry(key);
      let removed = 0;
      for (const [member, score] of entry?.members ?? []) {
        if (score >= min && score <= max) {
          entry?.members.delete(member);
          removed += 1;
        }
      }
      return removed;
    });
    return this;
  }

  zadd(key: string, { score, member }: { score: number; member: string }) {
    this.commands.push(() => {
      const entry = liveEntry(key) ?? { members: new Map(), expiresAt: null };
      store.set(key, entry);
      const isNew = !entry.members.has(member);
      entry.members.set(member, score);
      return isNew ? 1 : 0;
    });
    return this;
  }

  zcard(key: string) {
    this.commands.push(() => liveEntry(key)?.members.size ?? 0);
    return this;
  }

  zrange(key: string, start: number, stop: number, options?: { withScores?: boolean }) {
    this.commands.push(() => {
      const members = sortedMembers(liveEntry(key));
      const end = stop < 0 ? members.length + stop + 1 : stop + 1;
      const slice = members.slice(start, end);
      return options?.withScores ? slice.flat() : slice.map(([member]) => member);
    });
    return this;
  }

  pexpire(key: string, milliseconds: number) {
    this.commands.push(() => {
      const entry = liveEntry(key);
      if (!entry) return 0;
      entry.expiresAt = Date.now() + milliseconds;
      return 1;
    });
    return this;
  }

  async exec() {
    if (failure) throw failure;
    // All commands run back to back with nothing in between, like MULTI/EXEC.
    return this.commands.map((command) => command());
  }
}

export class FakeRedis {
  multi() {
    return new FakeTransaction();
  }

  async ping() {
    if (failure) throw failure;
    return "PONG";
  }

  async zrem(key: string, ...members: string[]) {
    if (failure) throw failure;
    const entry = liveEntry(key);
    return members.filter((member) => entry?.members.delete(member)).length;
  }

  /** Makes every subsequent command fail, simulating an outage. */
  static failWith(error: Error) {
    failure = error;
  }

  /** Number of attempts currently stored under keys containing `fragment`. */
  static countAttempts(fragment = ""): number {
    let total = 0;
    for (const key of [...store.keys()]) {
      if (key.includes(fragment)) total += liveEntry(key)?.members.size ?? 0;
    }
    return total;
  }

  static reset() {
    store.clear();
    failure = null;
  }
}
