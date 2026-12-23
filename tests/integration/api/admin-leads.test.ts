import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getLead, PATCH as patchLead } from "@/app/api/leads/[id]/route";
import { GET as listLeads } from "@/app/api/leads/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getLeadsCollection } from "@/lib/db/collections";
import type { Lead, LeadDocument, LeadListItem, LeadStatus } from "@/types/lead";
import { adminCookie, makeLead, seed, setupLeadsTestDatabase } from "../../helpers/leads-database";

// `after` only works inside a real Next.js request. Webhook delivery after a
// status change is covered in lead-qualified-webhook.test.ts.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));

setupLeadsTestDatabase();

async function storedLead(id: ObjectId): Promise<LeadDocument | null> {
  return (await getLeadsCollection()).findOne({ _id: id });
}

async function requestList(query = "", { authenticated = true } = {}) {
  const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
  const response = await listLeads(new NextRequest(`http://localhost/api/leads${query}`, { headers }));
  return { status: response.status, body: await response.json() };
}

async function listNames(query = ""): Promise<string[]> {
  const { status, body } = await requestList(query);
  expect(status).toBe(200);
  return body.data.leads.map((lead: LeadListItem) => lead.name);
}

async function requestDetails(id: string, { authenticated = true } = {}) {
  const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
  const response = await getLead(new NextRequest(`http://localhost/api/leads/${id}`, { headers }), {
    params: Promise.resolve({ id }),
  });
  return { status: response.status, body: await response.json() };
}

async function requestStatusChange(
  id: string,
  body: unknown,
  { authenticated = true, headers = {} as Record<string, string> } = {},
) {
  const response = await patchLead(
    new NextRequest(`http://localhost/api/leads/${id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        ...(authenticated ? { cookie: await adminCookie() } : {}),
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
  return { status: response.status, body: await response.json() };
}

describe("GET /api/leads", () => {
  describe("authentication", () => {
    it("rejects a request without a session cookie and returns no leads", async () => {
      await seed(makeLead());

      const { status, body } = await requestList("", { authenticated: false });

      expect(status).toBe(401);
      expect(body).toEqual({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Your session has expired. Please sign in again." },
      });
    });

    it("rejects a forged session cookie", async () => {
      const response = await listLeads(
        new NextRequest("http://localhost/api/leads", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=eyJhbGciOiJub25lIn0.eyJzdWIiOiJhZG1pbiJ9.` },
        }),
      );

      expect(response.status).toBe(401);
    });

    it("rejects a session cookie that expired after its 8 hours", async () => {
      await seed(makeLead());
      vi.useFakeTimers({ toFake: ["Date"] });
      let expiredCookie: string;
      try {
        vi.setSystemTime(Date.now() - 8 * 60 * 60 * 1000 - 1000);
        expiredCookie = await adminCookie();
      } finally {
        vi.useRealTimers();
      }

      const response = await listLeads(
        new NextRequest("http://localhost/api/leads", { headers: { cookie: expiredCookie } }),
      );

      expect(response.status).toBe(401);
      expect(JSON.stringify(await response.json())).not.toContain("Lead");
    });
  });

  it("returns leads newest first, without the message or status history", async () => {
    await seed(
      makeLead({ name: "Middle", createdAt: new Date("2026-03-02T10:00:00Z") }),
      makeLead({ name: "Newest", createdAt: new Date("2026-03-03T10:00:00Z") }),
      makeLead({ name: "Oldest", createdAt: new Date("2026-03-01T10:00:00Z") }),
    );

    const { body } = await requestList();

    expect(body.data.leads.map((lead: LeadListItem) => lead.name)).toEqual([
      "Newest",
      "Middle",
      "Oldest",
    ]);
    const [first] = body.data.leads;
    expect(first.id).toMatch(/^[a-f\d]{24}$/);
    expect(first).not.toHaveProperty("message");
    expect(first).not.toHaveProperty("statusHistory");
    expect(first).not.toHaveProperty("_id");
  });

  describe("search", () => {
    beforeEach(async () => {
      await seed(
        makeLead({ name: "Arun Kumar", email: "arun.k@example.com", phone: "9000000001" }),
        makeLead({ name: "Priya Sharma", email: "priya@zoho.in", phone: "9000000002" }),
        makeLead({ name: "Rahul Verma", email: "rahul@example.com", phone: "9123456789" }),
      );
    });

    it("matches part of the name, ignoring case", async () => {
      expect(await listNames("?search=ARUN")).toEqual(["Arun Kumar"]);
      expect(await listNames("?search=sharma")).toEqual(["Priya Sharma"]);
    });

    it("matches part of the email", async () => {
      expect(await listNames("?search=zoho")).toEqual(["Priya Sharma"]);
    });

    it("matches part of the phone number, with or without spaces", async () => {
      expect(await listNames("?search=91234")).toEqual(["Rahul Verma"]);
      expect(await listNames(`?search=${encodeURIComponent("91234 56789")}`)).toEqual([
        "Rahul Verma",
      ]);
    });

    it("treats regular-expression characters as plain text", async () => {
      await seed(makeLead({ name: "Dot.Com Labs" }), makeLead({ name: "DotXCom Labs" }));

      expect(await listNames("?search=dot.com")).toEqual(["Dot.Com Labs"]);
      expect(await listNames(`?search=${encodeURIComponent(".*")}`)).toEqual([]);
      expect(await listNames(`?search=${encodeURIComponent("(")}`)).toEqual([]);
    });

    it("ignores surrounding spaces and treats an empty search as no search", async () => {
      expect(await listNames(`?search=${encodeURIComponent("  priya  ")}`)).toEqual([
        "Priya Sharma",
      ]);
      expect(await listNames("?search=")).toHaveLength(3);
    });
  });

  describe("filters", () => {
    beforeEach(async () => {
      await seed(
        makeLead({ name: "Small new", budget: "under_50k", status: "new" }),
        makeLead({ name: "Big new", budget: "over_10l", status: "new" }),
        makeLead({ name: "Big qualified", budget: "over_10l", status: "qualified" }),
        makeLead({ name: "Mid contacted", budget: "1l_to_5l", status: "contacted" }),
      );
    });

    it("filters by budget", async () => {
      expect(await listNames("?budget=over_10l")).toEqual(["Big qualified", "Big new"]);
      expect(await listNames("?budget=5l_to_10l")).toEqual([]);
    });

    it("accepts a budget range written the short way, such as 1L-5L", async () => {
      expect(await listNames("?budget=1L-5L")).toEqual(["Mid contacted"]);
      expect(await listNames("?budget=1l-5l")).toEqual(["Mid contacted"]);
    });

    it("filters by status", async () => {
      expect(await listNames("?status=new")).toEqual(["Big new", "Small new"]);
    });

    it("combines search, budget and status", async () => {
      const { body } = await requestList("?search=big&budget=over_10l&status=qualified");

      expect(body.data.leads.map((lead: LeadListItem) => lead.name)).toEqual(["Big qualified"]);
      expect(body.data.pagination.total).toBe(1);
    });

    it("reports summary counts for all leads, regardless of filters", async () => {
      const { body } = await requestList("?status=contacted");

      expect(body.data.summary).toEqual({
        total: 4,
        byStatus: { new: 2, contacted: 1, qualified: 1, lost: 0 },
      });
    });
  });

  describe("pagination", () => {
    beforeEach(async () => {
      await seed(...Array.from({ length: 12 }, (_, index) => makeLead({ name: `P${index + 1}` })));
    });

    it("returns the requested page and the totals needed to page through results", async () => {
      const { body } = await requestList("?page=1&limit=5");

      expect(body.data.leads.map((lead: LeadListItem) => lead.name)).toEqual([
        "P12",
        "P11",
        "P10",
        "P9",
        "P8",
      ]);
      expect(body.data.pagination).toEqual({
        page: 1,
        limit: 5,
        total: 12,
        totalPages: 3,
        hasPreviousPage: false,
        hasNextPage: true,
      });
    });

    it("covers every lead exactly once across pages", async () => {
      const pages = [
        await listNames("?page=1&limit=5"),
        await listNames("?page=2&limit=5"),
        await listNames("?page=3&limit=5"),
      ];

      expect(pages.map((names) => names.length)).toEqual([5, 5, 2]);
      expect(new Set(pages.flat()).size).toBe(12);
    });

    it("returns an empty page past the end, with correct totals", async () => {
      const { body } = await requestList("?page=4&limit=5");

      expect(body.data.leads).toEqual([]);
      expect(body.data.pagination).toMatchObject({
        page: 4,
        total: 12,
        totalPages: 3,
        hasNextPage: false,
        hasPreviousPage: true,
      });
    });

    it("defaults to page 1 with 10 leads per page", async () => {
      const { body } = await requestList();

      expect(body.data.leads).toHaveLength(10);
      expect(body.data.pagination).toMatchObject({ page: 1, limit: 10, totalPages: 2 });
    });
  });

  describe("query validation", () => {
    it.each([
      ["page=0", "page must be at least 1"],
      ["page=-1", "page must be a positive whole number"],
      ["page=abc", "page must be a positive whole number"],
      ["page=1.5", "page must be a positive whole number"],
      ["limit=0", "limit must be at least 1"],
      ["limit=51", "limit must be at most 50"],
      ["budget=1L-50L", "budget must be one of: under_50k, 50k_to_1l, 1l_to_5l, 5l_to_10l, over_10l"],
      ["budget=premium", "budget must be one of: under_50k, 50k_to_1l, 1l_to_5l, 5l_to_10l, over_10l"],
      ["status=converted", "status must be one of: new, contacted, qualified, lost"],
      [`search=${"x".repeat(101)}`, "search must be at most 100 characters"],
    ])("rejects ?%s with 400", async (query, message) => {
      const { status, body } = await requestList(`?${query}`);

      expect(status).toBe(400);
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(Object.values(body.error.details ?? {}).flat()).toContain(message);
    });

    it.each(["search[$ne]=x", "sort=name", "status[$gt]="])(
      "rejects the unknown or operator-style parameter ?%s",
      async (query) => {
        const { status } = await requestList(`?${query}`);
        expect(status).toBe(400);
      },
    );

    it("rejects a repeated parameter", async () => {
      const { status, body } = await requestList("?status=new&status=lost");

      expect(status).toBe(400);
      expect(body.error.message).toBe('Query parameter "status" must only be given once');
    });
  });
});

describe("GET /api/leads/[id]", () => {
  it("returns the full lead, including message and status history", async () => {
    const [lead] = await seed(makeLead({ name: "Asha Rao", message: "Need a CRM" }));

    const { status, body } = await requestDetails(lead._id.toHexString());

    expect(status).toBe(200);
    expect(body.data.lead).toMatchObject({
      id: lead._id.toHexString(),
      name: "Asha Rao",
      message: "Need a CRM",
      status: "new",
      statusHistory: [{ status: "new", changedAt: lead.createdAt.toISOString() }],
      createdAt: lead.createdAt.toISOString(),
    });
  });

  it("rejects unauthenticated requests, invalid ids and unknown leads", async () => {
    const [lead] = await seed(makeLead());

    expect((await requestDetails(lead._id.toHexString(), { authenticated: false })).status).toBe(401);
    expect((await requestDetails("not-an-id")).status).toBe(400);
    expect((await requestDetails(new ObjectId().toHexString())).status).toBe(404);
  });
});

describe("PATCH /api/leads/[id]", () => {
  it("rejects unauthenticated requests without changing the lead", async () => {
    const [lead] = await seed(makeLead());

    const { status } = await requestStatusChange(
      lead._id.toHexString(),
      { status: "contacted" },
      { authenticated: false },
    );

    expect(status).toBe(401);
    expect((await storedLead(lead._id))?.status).toBe("new");
  });

  it.each([
    ["Sec-Fetch-Site: cross-site", { "sec-fetch-site": "cross-site" }],
    ["an Origin from another site", { origin: "https://evil.example", host: "localhost" }],
  ])("rejects a cross-site request (%s) even with a valid session", async (_case, headers) => {
    const [lead] = await seed(makeLead());

    const { status, body } = await requestStatusChange(
      lead._id.toHexString(),
      { status: "contacted" },
      { headers },
    );

    expect(status).toBe(403);
    expect(body.error.code).toBe("FORBIDDEN");
    expect((await storedLead(lead._id))?.status).toBe("new");
  });

  it("accepts a same-origin browser request", async () => {
    const [lead] = await seed(makeLead());

    const { status } = await requestStatusChange(
      lead._id.toHexString(),
      { status: "contacted" },
      { headers: { "sec-fetch-site": "same-origin", origin: "http://localhost", host: "localhost" } },
    );

    expect(status).toBe(200);
  });

  it.each(["123", "not-an-object-id", "zzzzzzzzzzzzzzzzzzzzzzzz", "aaaaaaaaaaaa", `${"a".repeat(24)}x`])(
    "rejects the invalid id %j with 400",
    async (id) => {
      const { status, body } = await requestStatusChange(id, { status: "contacted" });

      expect(status).toBe(400);
      expect(body.error.message).toBe("Invalid lead id");
    },
  );

  it("returns 404 for a well-formed id that doesn't exist", async () => {
    const { status } = await requestStatusChange(new ObjectId().toHexString(), {
      status: "contacted",
    });

    expect(status).toBe(404);
  });

  it.each([
    ["an unknown status", { status: "converted" }],
    ["an uppercase status", { status: "NEW" }],
    ["an empty status", { status: "" }],
    ["a missing status", {}],
    ["extra fields", { status: "contacted", name: "Changed", statusHistory: [] }],
    ["an operator object", { status: { $ne: "new" } }],
    ["malformed JSON", "{status:"],
  ])("rejects %s with 400 and leaves the lead unchanged", async (_case, body) => {
    const [lead] = await seed(makeLead());

    const { status, body: response } = await requestStatusChange(lead._id.toHexString(), body);

    expect(status).toBe(400);
    expect(response.error.code).toBe("VALIDATION_ERROR");
    const stored = await storedLead(lead._id);
    expect(stored?.status).toBe("new");
    expect(stored?.statusHistory).toHaveLength(1);
    expect(stored?.name).toBe(lead.name);
  });

  it("updates the status and updatedAt, and appends a timestamped history entry", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();

    const before = Date.now();
    const { status, body } = await requestStatusChange(id, { status: "contacted" });
    const after = Date.now();

    expect(status).toBe(200);
    expect(body.data.changed).toBe(true);
    const updated: Lead = body.data.lead;
    expect(updated.status).toBe("contacted");
    expect(updated.statusHistory).toHaveLength(2);
    expect(updated.statusHistory[0]).toEqual({
      status: "new",
      changedAt: lead.createdAt.toISOString(),
    });
    expect(updated.statusHistory[1]?.status).toBe("contacted");

    const changedAt = new Date(updated.statusHistory[1]?.changedAt ?? "").getTime();
    expect(changedAt).toBeGreaterThanOrEqual(before);
    expect(changedAt).toBeLessThanOrEqual(after);
    expect(updated.updatedAt).toBe(updated.statusHistory[1]?.changedAt);
    expect(updated.createdAt).toBe(lead.createdAt.toISOString());

    const stored = await storedLead(lead._id);
    expect(stored?.status).toBe("contacted");
    expect(stored?.statusHistory.map((entry) => entry.status)).toEqual(["new", "contacted"]);
  });

  it("keeps every previous history entry as the status keeps changing", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();

    const sequenceOfStatuses: LeadStatus[] = ["contacted", "qualified", "lost", "new"];
    for (const nextStatus of sequenceOfStatuses) {
      expect((await requestStatusChange(id, { status: nextStatus })).status).toBe(200);
    }

    const history = (await storedLead(lead._id))?.statusHistory ?? [];
    expect(history.map((entry) => entry.status)).toEqual(["new", ...sequenceOfStatuses]);
    expect(history[0]?.changedAt).toEqual(lead.createdAt);
    const times = history.map((entry) => entry.changedAt.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("does not add a duplicate entry when the status is already the requested one", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();
    await requestStatusChange(id, { status: "contacted" });
    const afterFirstChange = await storedLead(lead._id);

    const { status, body } = await requestStatusChange(id, { status: "contacted" });

    expect(status).toBe(200);
    expect(body.data.changed).toBe(false);
    expect(body.data.lead.statusHistory).toHaveLength(2);
    const stored = await storedLead(lead._id);
    expect(stored?.statusHistory).toEqual(afterFirstChange?.statusHistory);
    expect(stored?.updatedAt).toEqual(afterFirstChange?.updatedAt);
  });

  it("adds exactly one entry when the same change is sent several times at once", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => requestStatusChange(id, { status: "qualified" })),
    );

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200]);
    expect(responses.filter((response) => response.body.data.changed)).toHaveLength(1);
    const history = (await storedLead(lead._id))?.statusHistory ?? [];
    expect(history.map((entry) => entry.status)).toEqual(["new", "qualified"]);
  });

  it("keeps both entries when different changes arrive at the same moment", async () => {
    const [lead] = await seed(makeLead());
    const id = lead._id.toHexString();

    await Promise.all([
      requestStatusChange(id, { status: "contacted" }),
      requestStatusChange(id, { status: "lost" }),
    ]);

    const stored = await storedLead(lead._id);
    const statuses = stored?.statusHistory.map((entry) => entry.status) ?? [];
    expect(statuses).toHaveLength(3);
    expect(statuses[0]).toBe("new");
    expect(new Set(statuses.slice(1))).toEqual(new Set(["contacted", "lost"]));
    // The current status is whichever change was applied last.
    expect(stored?.status).toBe(statuses[2]);
  });
});

describe("leads saved before status history existed", () => {
  it("get their creation entry when the collection is first prepared", async () => {
    const legacyId = new ObjectId();
    const createdAt = new Date("2026-01-15T08:00:00Z");
    const leads = await getLeadsCollection();
    const legacy: Omit<LeadDocument, "statusHistory"> = {
      _id: legacyId,
      name: "Legacy Lead",
      email: "legacy@example.com",
      phone: "9888888888",
      company: "Old Co",
      budget: "under_50k",
      message: "Saved in an earlier version",
      source: "website",
      status: "new",
      createdAt,
      updatedAt: createdAt,
    };
    await leads.insertOne(legacy as LeadDocument);

    // A fresh module instance runs the one-time collection setup again, like a new server process.
    vi.resetModules();
    const { getLeadsCollection: getFreshLeadsCollection } = await import("@/lib/db/collections");
    await getFreshLeadsCollection();

    expect((await storedLead(legacyId))?.statusHistory).toEqual([
      { status: "new", changedAt: createdAt },
    ]);
  });
});
