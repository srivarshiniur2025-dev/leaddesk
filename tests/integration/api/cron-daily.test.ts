import type { MongoClient } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/daily/route";
import { getDailySummary, kolkataDay, previousKolkataDay } from "@/lib/reports/daily-summary";
import { makeLead, seed, setupLeadsTestDatabase } from "../../helpers/leads-database";

setupLeadsTestDatabase();

const CRON_SECRET = "test-cron-secret-0123456789";
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  vi.spyOn(console, "info").mockImplementation(() => {});
});

function callDailyCron(authorization?: string): Promise<Response> {
  const headers: Record<string, string> = authorization ? { authorization } : {};
  return GET(new Request("http://localhost/api/cron/daily", { headers }));
}

describe("GET /api/cron/daily", () => {
  describe("authentication", () => {
    it("rejects a request without an Authorization header with 401", async () => {
      const response = await callDailyCron();

      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe("UNAUTHORIZED");
    });

    it.each([
      ["a wrong secret", "Bearer wrong-secret-0123456789"],
      ["the secret without the Bearer prefix", CRON_SECRET],
      ["the secret with another scheme", `Basic ${CRON_SECRET}`],
      ["the secret with extra characters", `Bearer ${CRON_SECRET}x`],
    ])("rejects %s with 401 and returns no data", async (_case, authorization) => {
      const response = await callDailyCron(authorization);
      const body = await response.json();

      expect(response.status).toBe(401);
      expect(body.data).toBeUndefined();
    });

    it("refuses every request with 503 when CRON_SECRET isn't configured", async () => {
      vi.stubEnv("CRON_SECRET", undefined);

      const response = await callDailyCron("Bearer undefined");

      expect(response.status).toBe(503);
      expect(JSON.stringify(await response.json())).not.toContain("CRON_SECRET");
    });
  });

  it("returns yesterday's summary for a valid secret", async () => {
    const yesterday = previousKolkataDay(new Date());
    const midYesterday = new Date(yesterday.start.getTime() + 12 * HOUR);
    await seed(
      makeLead({ status: "new", budget: "under_50k", createdAt: midYesterday }),
      makeLead({ status: "qualified", budget: "over_10l", createdAt: midYesterday }),
      makeLead({ status: "new", budget: "under_50k", createdAt: new Date(yesterday.end.getTime() + HOUR) }),
    );

    const calledAt = Date.now();
    const response = await callDailyCron(`Bearer ${CRON_SECRET}`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(Date.parse(body.data.generatedAt)).toBeGreaterThanOrEqual(calledAt);
    expect(body).toEqual({
      success: true,
      data: {
        date: yesterday.date,
        timeZone: "Asia/Kolkata",
        from: yesterday.start.toISOString(),
        to: yesterday.end.toISOString(),
        generatedAt: expect.any(String),
        totalLeads: 2,
        byStatus: { new: 1, contacted: 0, qualified: 1, lost: 0 },
        byBudget: { under_50k: 1, "50k_to_1l": 0, "1l_to_5l": 0, "5l_to_10l": 0, over_10l: 1 },
      },
    });
  });

  describe("re-running a missed day with ?date=", () => {
    function callWithQuery(query: string, authorization = `Bearer ${CRON_SECRET}`) {
      return GET(new Request(`http://localhost/api/cron/daily${query}`, { headers: { authorization } }));
    }

    it("summarises the requested India-time day", async () => {
      const day = kolkataDay("2026-03-01");
      await seed(
        makeLead({ status: "lost", budget: "over_10l", createdAt: day.start }),
        makeLead({ status: "new", createdAt: day.end }),
      );

      const response = await callWithQuery("?date=2026-03-01");
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data).toMatchObject({
        date: "2026-03-01",
        from: "2026-02-28T18:30:00.000Z",
        to: "2026-03-01T18:30:00.000Z",
        totalLeads: 1,
        byStatus: { new: 0, contacted: 0, qualified: 0, lost: 1 },
      });
    });

    it("refuses today and future dates, because those days aren't over yet", async () => {
      const today = kolkataDay(previousKolkataDay(new Date(Date.now() + 24 * HOUR)).date);

      expect((await callWithQuery(`?date=${today.date}`)).status).toBe(400);
      expect((await callWithQuery("?date=2999-01-01")).status).toBe(400);
    });

    it.each(["?date=2026-02-30", "?date=2026-13-01", "?date=01-03-2026", "?date=", "?day=2026-03-01", "?date=2026-03-01&date=2026-03-02"])(
      "rejects %s with 400",
      async (query) => {
        expect((await callWithQuery(query)).status).toBe(400);
      },
    );

    it("checks the secret before looking at the date", async () => {
      expect((await callWithQuery("?date=2026-03-01", "Bearer wrong-secret-0123456789")).status).toBe(401);
      expect((await callWithQuery("?date=broken", "Bearer wrong-secret-0123456789")).status).toBe(401);
    });
  });

  it("answers with a generic 500 and no internal details when the database fails", async () => {
    const globalForMongo = globalThis as typeof globalThis & { _mongoClientPromise?: Promise<MongoClient> };
    const errorLog = vi.mocked(console.error);
    await (await globalForMongo._mongoClientPromise!).close();

    try {
      const response = await callDailyCron(`Bearer ${CRON_SECRET}`);
      const body = await response.json();

      expect(response.status).toBe(500);
      expect(body).toEqual({
        success: false,
        error: { code: "INTERNAL_SERVER_ERROR", message: "Something went wrong. Please try again later." },
      });
      expect(errorLog).toHaveBeenCalled();
    } finally {
      // The next test connects again.
      delete globalForMongo._mongoClientPromise;
    }
  });
});

describe("daily summary counts", () => {
  // 18:30 IST on 23 December 2026; "yesterday" is 22 December IST,
  // which is 2026-12-21T18:30Z up to (not including) 2026-12-22T18:30Z.
  const RUN_AT = new Date("2026-12-23T13:00:00Z");
  const START = new Date("2026-12-21T18:30:00Z");
  const END = new Date("2026-12-22T18:30:00Z");

  it("counts only leads created between midnight and midnight India time", async () => {
    await seed(
      makeLead({ name: "First moment", createdAt: START }),
      makeLead({ name: "Last moment", createdAt: new Date(END.getTime() - 1) }),
      makeLead({ name: "Day before", createdAt: new Date(START.getTime() - 1) }),
      makeLead({ name: "Today", createdAt: END }),
    );

    const summary = await getDailySummary(RUN_AT);

    expect(summary).toMatchObject({ date: "2026-12-22", from: START.toISOString(), to: END.toISOString() });
    expect(summary.totalLeads).toBe(2);
  });

  it("groups yesterday's leads by status and by budget, with zero for missing groups", async () => {
    const at = new Date(START.getTime() + 6 * HOUR);
    await seed(
      makeLead({ status: "new", budget: "1l_to_5l", createdAt: at }),
      makeLead({ status: "new", budget: "1l_to_5l", createdAt: at }),
      makeLead({ status: "contacted", budget: "under_50k", createdAt: at }),
      makeLead({ status: "qualified", budget: "5l_to_10l", createdAt: at }),
      makeLead({ status: "lost", budget: "1l_to_5l", createdAt: at }),
      makeLead({ status: "qualified", budget: "over_10l", createdAt: new Date(END.getTime() + HOUR) }),
    );

    const summary = await getDailySummary(RUN_AT);

    expect(summary.totalLeads).toBe(5);
    expect(summary.byStatus).toEqual({ new: 2, contacted: 1, qualified: 1, lost: 1 });
    expect(summary.byBudget).toEqual({ under_50k: 1, "50k_to_1l": 0, "1l_to_5l": 3, "5l_to_10l": 1, over_10l: 0 });
  });

  it("counts each lead's status at the time the summary runs, not at the end of the day", async () => {
    // Created yesterday as "new", qualified this morning (after yesterday ended).
    await seed(
      makeLead({
        status: "qualified",
        createdAt: new Date(START.getTime() + HOUR),
        statusHistory: [
          { status: "new", changedAt: new Date(START.getTime() + HOUR) },
          { status: "qualified", changedAt: new Date(END.getTime() + 2 * HOUR) },
        ],
      }),
    );

    const summary = await getDailySummary(RUN_AT);

    expect(summary.generatedAt).toBe(RUN_AT.toISOString());
    expect(summary.byStatus).toEqual({ new: 0, contacted: 0, qualified: 1, lost: 0 });
  });

  it("reports zeros for a day without leads", async () => {
    const summary = await getDailySummary(RUN_AT);

    expect(summary.totalLeads).toBe(0);
    expect(Object.values(summary.byStatus).every((count) => count === 0)).toBe(true);
    expect(Object.values(summary.byBudget).every((count) => count === 0)).toBe(true);
  });
});
