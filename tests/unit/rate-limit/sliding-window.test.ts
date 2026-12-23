import type { Redis } from "@upstash/redis";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSlidingWindowLimiter } from "@/lib/rate-limit/sliding-window";
import { FakeRedis } from "../../mocks/fake-upstash-redis";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const START = new Date("2026-01-01T10:00:00Z");

function createLimiter() {
  return createSlidingWindowLimiter({
    redis: new FakeRedis() as unknown as Redis,
    prefix: "test",
    limit: 5,
    windowMs: HOUR,
  });
}

function advanceBy(ms: number) {
  vi.setSystemTime(Date.now() + ms);
}

describe("sliding window rate limiter (5 per rolling hour)", () => {
  beforeEach(() => {
    FakeRedis.reset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows the first attempt", async () => {
    const result = await createLimiter().check("203.0.113.7");

    expect(result).toEqual({ allowed: true, limit: 5, remaining: 4, retryAfterSeconds: 0 });
  });

  it("allows the fifth attempt and rejects the sixth", async () => {
    const limiter = createLimiter();
    const results = [];
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      results.push(await limiter.check("203.0.113.7"));
    }

    expect(results[4]).toMatchObject({ allowed: true, remaining: 0 });
    expect(results[5]).toEqual({
      allowed: false,
      limit: 5,
      remaining: 0,
      retryAfterSeconds: 3600,
    });
  });

  it("allows attempts again once the hour has passed", async () => {
    const limiter = createLimiter();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await limiter.check("203.0.113.7");
    }
    expect((await limiter.check("203.0.113.7")).allowed).toBe(false);

    advanceBy(HOUR - 1);
    expect((await limiter.check("203.0.113.7")).allowed).toBe(false);

    advanceBy(1);
    expect(await limiter.check("203.0.113.7")).toMatchObject({ allowed: true, remaining: 4 });
  });

  it("uses a rolling window: each attempt expires exactly one hour after it was made", async () => {
    const limiter = createLimiter();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await limiter.check("203.0.113.7");
      advanceBy(10 * MINUTE);
    }

    // 50 minutes after the first attempt: still 5 in the last hour.
    const rejected = await limiter.check("203.0.113.7");
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterSeconds).toBe(10 * 60);

    // 60 minutes after the first attempt, only that one has expired.
    advanceBy(10 * MINUTE);
    expect((await limiter.check("203.0.113.7")).allowed).toBe(true);
    expect((await limiter.check("203.0.113.7")).allowed).toBe(false);
  });

  it("does not let rejected attempts extend the block", async () => {
    const limiter = createLimiter();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await limiter.check("203.0.113.7");
    }
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      advanceBy(MINUTE);
      await limiter.check("203.0.113.7");
    }

    expect(FakeRedis.countAttempts("203.0.113.7")).toBe(5);
    vi.setSystemTime(START.getTime() + HOUR);
    expect((await limiter.check("203.0.113.7")).allowed).toBe(true);
  });

  it("tracks each client separately", async () => {
    const limiter = createLimiter();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await limiter.check("203.0.113.7");
    }

    expect((await limiter.check("198.51.100.20")).allowed).toBe(true);
  });

  it("throws instead of allowing the request when Redis fails", async () => {
    FakeRedis.failWith(new Error("connection refused"));

    await expect(createLimiter().check("203.0.113.7")).rejects.toThrow("connection refused");
  });
});
