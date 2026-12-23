import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getLead } from "@/app/api/leads/[id]/route";
import { POST } from "@/app/api/leads/route";
import { getLeadsCollection } from "@/lib/db/collections";
import { saveLeadEnquiry } from "@/lib/leads/save-lead-enquiry";
import type { LeadEnquiryInput } from "@/lib/validation/lead.schema";
import type { LeadDocument } from "@/types/lead";
import { adminCookie, setupLeadsTestDatabase } from "../../helpers/leads-database";
import { FakeRedis } from "../../mocks/fake-upstash-redis";

vi.mock("@upstash/redis", async () => {
  const { FakeRedis: Fake } = await import("../../mocks/fake-upstash-redis");
  return { Redis: Fake };
});

setupLeadsTestDatabase();

const HOUR = 60 * 60 * 1000;

const enquiry: LeadEnquiryInput = {
  name: "Asha Rao",
  email: "asha@example.com",
  phone: "9876543210",
  company: "Acme Pvt. Ltd.",
  budget: "1l_to_5l",
  message: "We need a CRM integration.",
  website: "",
};

beforeEach(() => {
  FakeRedis.reset();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
});

/** Submits the enquiry form through the real route, with the given changes to the enquiry. */
async function submit(changes: Record<string, unknown> = {}): Promise<unknown> {
  const response = await POST(
    new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-vercel-forwarded-for": "203.0.113.7" },
      body: JSON.stringify({ ...enquiry, ...changes }),
    }),
  );
  expect(response.status).toBe(201);
  return response.json();
}

async function storedLeads(): Promise<LeadDocument[]> {
  return (await getLeadsCollection()).find().sort({ createdAt: 1, _id: 1 }).toArray();
}

async function onlyStoredLead(): Promise<LeadDocument> {
  const leads = await storedLeads();
  expect(leads).toHaveLength(1);
  return leads[0]!;
}

/** Moves a lead's creation back in time, as if it had been submitted `hours` ago. */
async function submittedHoursAgo(email: string, hours: number): Promise<void> {
  const createdAt = new Date(Date.now() - hours * HOUR);
  await (await getLeadsCollection()).updateOne(
    { email },
    { $set: { createdAt, updatedAt: createdAt, statusHistory: [{ status: "new", changedAt: createdAt }] } },
  );
}

describe("POST /api/leads – duplicate detection within 24 hours", () => {
  describe("new leads", () => {
    it("creates a lead with status 'new' for an email and phone not seen before", async () => {
      const before = Date.now();
      await submit();

      const lead = await onlyStoredLead();
      expect(lead).toMatchObject({
        name: "Asha Rao",
        email: "asha@example.com",
        phone: "9876543210",
        company: "Acme Pvt. Ltd.",
        budget: "1l_to_5l",
        message: "We need a CRM integration.",
        source: "website",
        status: "new",
      });
      expect(lead.statusHistory).toEqual([{ status: "new", changedAt: lead.createdAt }]);
      expect(lead.updatedAt).toEqual(lead.createdAt);
      expect(lead.createdAt.getTime()).toBeGreaterThanOrEqual(before);
      expect(lead).not.toHaveProperty("website");
    });

    it("creates separate leads for different people", async () => {
      await submit();
      await submit({ name: "Ravi Kumar", email: "ravi@example.com", phone: "9123456780" });

      expect((await storedLeads()).map((lead) => lead.name)).toEqual(["Asha Rao", "Ravi Kumar"]);
    });
  });

  describe("repeat submissions", () => {
    it("updates the lead when the same email is submitted again within 24 hours", async () => {
      await submit();
      await submittedHoursAgo(enquiry.email, 23);

      await submit({
        name: "Asha R.",
        phone: "9123456780",
        company: "Rao Consulting",
        budget: "5l_to_10l",
        message: "Our budget has grown.",
      });

      const lead = await onlyStoredLead();
      expect(lead).toMatchObject({
        name: "Asha R.",
        email: "asha@example.com",
        phone: "9123456780",
        company: "Rao Consulting",
        budget: "5l_to_10l",
        message: "Our budget has grown.",
      });
      expect(lead.updatedAt.getTime()).toBeGreaterThan(lead.createdAt.getTime());
    });

    it("updates the lead when the same phone is submitted again within 24 hours", async () => {
      await submit();
      await submittedHoursAgo(enquiry.email, 23);

      await submit({ email: "asha.rao@work.example", message: "Writing from my work email." });

      const lead = await onlyStoredLead();
      expect(lead.email).toBe("asha.rao@work.example");
      expect(lead.phone).toBe("9876543210");
      expect(lead.message).toBe("Writing from my work email.");
    });

    it("recognises the email whatever its letter case", async () => {
      await submit({ email: "Asha@Example.com" });
      await submit({ email: "ASHA@EXAMPLE.COM", phone: "9123456780", message: "Second message" });

      const lead = await onlyStoredLead();
      expect(lead.email).toBe("asha@example.com");
      expect(lead.message).toBe("Second message");
    });

    it("keeps the original createdAt, status, status history and source", async () => {
      await submit();
      const leads = await getLeadsCollection();
      const contactedAt = new Date();
      await leads.updateOne(
        { email: enquiry.email },
        { $set: { status: "contacted" }, $push: { statusHistory: { status: "contacted", changedAt: contactedAt } } },
      );
      const before = await onlyStoredLead();

      await submit({ message: "Following up on our call." });

      const after = await onlyStoredLead();
      expect(after.message).toBe("Following up on our call.");
      expect(after.createdAt).toEqual(before.createdAt);
      expect(after.status).toBe("contacted");
      expect(after.statusHistory).toEqual(before.statusHistory);
      expect(after.source).toBe("website");
      expect(after.updatedAt.getTime()).toBeGreaterThanOrEqual(before.updatedAt.getTime());
    });

    it("answers a repeat submission exactly like a new one, so stored details aren't revealed", async () => {
      const first = await submit();
      const second = await submit();

      expect(second).toEqual(first);
    });
  });

  describe("email and phone belonging to two different leads", () => {
    it("updates only the lead with the matching email and never merges the two", async () => {
      await submit();
      await submit({ name: "Ravi Kumar", email: "ravi@example.com", phone: "9123456780" });
      const raviBefore = (await storedLeads())[1];

      await submit({ email: "asha@example.com", phone: "9123456780", message: "My new number." });

      const [asha, ravi] = await storedLeads();
      expect(await storedLeads()).toHaveLength(2);
      expect(asha).toMatchObject({ name: "Asha Rao", phone: enquiry.phone, message: "My new number." });
      expect(ravi).toEqual(raviBefore);
    });
  });

  it("matches a newly updated phone on the next enquiry", async () => {
    await submit();
    await submit({ phone: "9123456780" });
    await submit({ email: "new@example.com", phone: "9123456780" });
    expect(await onlyStoredLead()).toMatchObject({ email: "new@example.com", phone: "9123456780" });
  });

  it("matches a newly updated email on the next enquiry", async () => {
    await submit();
    await submit({ email: "new@example.com" });
    await submit({ email: "new@example.com", phone: "9123456780" });
    expect(await onlyStoredLead()).toMatchObject({ email: "new@example.com", phone: "9123456780" });
  });

  describe("outside the 24-hour window", () => {
    it("creates a new lead for the same email and leaves the old lead unchanged", async () => {
      await submit();
      await submittedHoursAgo(enquiry.email, 25);
      const [oldLead] = await storedLeads();

      await submit({ message: "Back with a new project." });

      const leads = await storedLeads();
      expect(leads).toHaveLength(2);
      expect(leads[0]).toEqual({ ...oldLead, duplicateKeys: expect.anything() });
      expect(leads[1]).toMatchObject({ email: "asha@example.com", message: "Back with a new project.", status: "new" });
    });

    it("creates a new lead for the same phone", async () => {
      await submit();
      await submittedHoursAgo(enquiry.email, 25);

      await submit({ email: "asha.rao@work.example" });

      expect(await storedLeads()).toHaveLength(2);
    });

    it("updates the new lead, not the old one, on the next repeat submission", async () => {
      await submit();
      await submittedHoursAgo(enquiry.email, 25);
      const [oldLead] = await storedLeads();
      await submit({ message: "Second project." });

      await submit({ message: "More details on the second project." });

      const leads = await storedLeads();
      expect(leads).toHaveLength(2);
      expect(leads[0]).toEqual({ ...oldLead, duplicateKeys: expect.anything() });
      expect(leads[1]?.message).toBe("More details on the second project.");
    });

    it("counts the 24 hours from when the lead was created, not from its last update", async () => {
      await submit();
      await submittedHoursAgo(enquiry.email, 25);
      await (await getLeadsCollection()).updateOne(
        { email: enquiry.email },
        { $set: { updatedAt: new Date(Date.now() - HOUR) } },
      );

      await submit();

      expect(await storedLeads()).toHaveLength(2);
    });
  });

  it("creates a single lead when the same new enquiry arrives several times at once", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => saveLeadEnquiry(enquiry)));

    expect(await storedLeads()).toHaveLength(1);
    expect(results.filter((result) => result.created)).toHaveLength(1);
  });

  it("never sends the internal duplicate keys to the browser", async () => {
    await submit();
    const lead = await onlyStoredLead();
    const id = lead._id.toHexString();

    const response = await getLead(
      new NextRequest(`http://localhost/api/leads/${id}`, { headers: { cookie: await adminCookie() } }),
      { params: Promise.resolve({ id }) },
    );

    expect(response.status).toBe(200);
    expect(JSON.stringify(await response.json())).not.toContain("duplicateKeys");
  });
});

describe("databases created by earlier versions", () => {
  it("lose the old one-lead-per-email index, so a repeat after 24 hours can be saved", async () => {
    const leads = await getLeadsCollection();
    await leads.createIndex({ email: 1 }, { name: "email_unique", unique: true });

    // A fresh module instance runs the one-time collection setup again, like a new server process.
    vi.resetModules();
    const { getLeadsCollection: getFreshLeadsCollection } = await import("@/lib/db/collections");
    await getFreshLeadsCollection();

    expect(await leads.indexExists("email_unique")).toBe(false);
    await submit();
    await submittedHoursAgo(enquiry.email, 25);
    await submit();
    expect(await storedLeads()).toHaveLength(2);
  });
});
