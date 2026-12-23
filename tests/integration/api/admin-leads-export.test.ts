import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as exportLeads } from "@/app/api/leads/export/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { leadExportFilename } from "@/lib/leads/export-leads";
import { MAX_LEADS_PAGE_SIZE } from "@/lib/validation/lead-query.schema";
import { adminCookie, makeLead, seed, setupLeadsTestDatabase } from "../../helpers/leads-database";

setupLeadsTestDatabase();

const HEADER = [
  "name",
  "email",
  "phone",
  "company",
  "budget",
  "message",
  "status",
  "createdAt",
  "updatedAt",
];
const HEADER_LINE = `${HEADER.map((column) => `"${column}"`).join(",")}\r\n`;
const BOM = "\uFEFF";

async function requestExport(query = "", { authenticated = true } = {}) {
  const headers: Record<string, string> = authenticated ? { cookie: await adminCookie() } : {};
  const response = await exportLeads(
    new NextRequest(`http://localhost/api/leads/export${query}`, { headers }),
  );
  const bytes = new Uint8Array(await response.arrayBuffer());
  // `ignoreBOM` keeps the byte order mark in the text, so tests can check it's there.
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  return { status: response.status, headers: response.headers, bytes, text };
}

/** Minimal RFC 4180 parser, used to check that every value survives the round trip. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r" && text[index + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      index += 1;
    } else {
      field += char;
    }
  }

  return rows;
}

async function exportRows(query = ""): Promise<string[][]> {
  const { status, text } = await requestExport(query);
  expect(status).toBe(200);
  expect(text.startsWith(BOM)).toBe(true);
  const [header, ...rows] = parseCsv(text.slice(BOM.length));
  expect(header).toEqual(HEADER);
  return rows;
}

async function exportNames(query = ""): Promise<string[]> {
  return (await exportRows(query)).map((row) => row[0]);
}

describe("GET /api/leads/export", () => {
  describe("authentication", () => {
    it("rejects a request without a session cookie and returns no lead data", async () => {
      await seed(makeLead({ name: "Private Person" }));

      const { status, headers, text } = await requestExport("", { authenticated: false });

      expect(status).toBe(401);
      expect(headers.get("content-type")).toContain("application/json");
      expect(headers.get("content-disposition")).toBeNull();
      expect(JSON.parse(text)).toEqual({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Your session has expired. Please sign in again." },
      });
      expect(text).not.toContain("Private Person");
    });

    it("rejects a forged session cookie", async () => {
      const response = await exportLeads(
        new NextRequest("http://localhost/api/leads/export", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=eyJhbGciOiJub25lIn0.eyJzdWIiOiJhZG1pbiJ9.` },
        }),
      );

      expect(response.status).toBe(401);
    });
  });

  describe("response", () => {
    it("is a UTF-8 CSV download named after today's date that must not be cached", async () => {
      await seed(makeLead());

      const { status, headers, bytes } = await requestExport();

      expect(status).toBe(200);
      expect(headers.get("content-type")).toBe("text/csv; charset=utf-8");
      expect(headers.get("content-disposition")).toBe(
        `attachment; filename="${leadExportFilename(new Date())}"`,
      );
      expect(headers.get("content-disposition")).toMatch(
        /^attachment; filename="leaddesk-leads-\d{4}-\d{2}-\d{2}\.csv"$/,
      );
      expect(headers.get("cache-control")).toBe("no-store");
      // UTF-8 byte order mark, so Excel reads "₹" correctly.
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    });

    it("names the file with the UTC date", () => {
      expect(leadExportFilename(new Date("2026-12-22T18:30:00Z"))).toBe(
        "leaddesk-leads-2026-12-22.csv",
      );
    });

    it("has exactly the requested columns, with readable labels and ISO 8601 UTC dates", async () => {
      await seed(
        makeLead({
          name: "Asha Rao",
          email: "asha@example.com",
          phone: "9876543210",
          company: "Acme Pvt. Ltd.",
          budget: "over_10l",
          message: "We need a CRM integration.",
          status: "qualified",
          createdAt: new Date("2026-03-01T09:00:00Z"),
          updatedAt: new Date("2026-03-02T10:30:00Z"),
        }),
      );

      expect(await exportRows()).toEqual([
        [
          "Asha Rao",
          "asha@example.com",
          "9876543210",
          "Acme Pvt. Ltd.",
          "Above ₹10 lakh",
          "We need a CRM integration.",
          "Qualified",
          "2026-03-01T09:00:00.000Z",
          "2026-03-02T10:30:00.000Z",
        ],
      ]);
    });

    it("leaves out internal fields such as the id, source and status history", async () => {
      const [lead] = await seed(makeLead({ source: "referral" }));

      const { text } = await requestExport();

      expect(text).not.toContain(lead._id.toHexString());
      expect(text).not.toContain("referral");
      expect(text).not.toContain("statusHistory");
    });
  });

  describe("filters", () => {
    it("applies the search to name, email and phone", async () => {
      await seed(
        makeLead({ name: "Arun Kumar", email: "a.kumar@example.com", phone: "9811111111" }),
        makeLead({ name: "Priya Shah", email: "arun.p@example.com", phone: "9822222222" }),
        makeLead({ name: "Ravi Iyer", email: "ravi@example.com", phone: "9833333333" }),
      );

      expect(await exportNames("?search=arun")).toEqual(["Priya Shah", "Arun Kumar"]);
      expect(await exportNames("?search=ARUN.P")).toEqual(["Priya Shah"]);
      expect(await exportNames("?search=98333%2033333")).toEqual(["Ravi Iyer"]);
    });

    it("treats search text literally, not as a regular expression", async () => {
      await seed(makeLead({ name: "Abc Traders" }), makeLead({ name: "A.c Traders" }));

      expect(await exportNames("?search=a.c")).toEqual(["A.c Traders"]);
    });

    it("applies the budget and status filters, alone and together", async () => {
      await seed(
        makeLead({ name: "Big new", budget: "over_10l", status: "new" }),
        makeLead({ name: "Big qualified", budget: "over_10l", status: "qualified" }),
        makeLead({ name: "Small qualified", budget: "under_50k", status: "qualified" }),
      );

      expect(await exportNames("?budget=over_10l")).toEqual(["Big qualified", "Big new"]);
      expect(await exportNames("?status=qualified")).toEqual(["Small qualified", "Big qualified"]);
      expect(await exportNames("?budget=over_10l&status=qualified")).toEqual(["Big qualified"]);
    });

    it("accepts the same budget forms as the leads list, such as 1L-5L", async () => {
      await seed(
        makeLead({ name: "Mid", budget: "1l_to_5l" }),
        makeLead({ name: "Small", budget: "under_50k" }),
      );

      expect(await exportNames("?budget=1L-5L")).toEqual(["Mid"]);
    });

    it("combines search with the other filters", async () => {
      await seed(
        makeLead({ name: "Arun New", status: "new" }),
        makeLead({ name: "Arun Lost", status: "lost" }),
        makeLead({ name: "Meera New", status: "new" }),
      );

      expect(await exportNames("?search=arun&status=new")).toEqual(["Arun New"]);
    });
  });

  it("exports every matching lead, newest first, not just one page", async () => {
    const total = MAX_LEADS_PAGE_SIZE + 10;
    await seed(...Array.from({ length: total }, (_, index) => makeLead({ name: `Bulk ${index + 1}` })));

    const names = await exportNames();

    expect(names).toHaveLength(total);
    expect(names[0]).toBe(`Bulk ${total}`);
    expect(names.at(-1)).toBe("Bulk 1");
    expect(new Set(names).size).toBe(total);
  });

  describe("escaping", () => {
    it("keeps commas, double quotes and line breaks inside their cells", async () => {
      const tricky = {
        name: "Rao, Asha",
        company: 'The "Best" Co',
        message: 'Line 1, with a comma\nLine 2 with "quotes"\r\nLine 3',
      };
      await seed(makeLead(tricky));

      const { text } = await requestExport();
      const rows = await exportRows();

      expect(text).toContain('"Rao, Asha"');
      expect(text).toContain('"The ""Best"" Co"');
      expect(text).toContain('"Line 1, with a comma\nLine 2 with ""quotes""\r\nLine 3"');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveLength(HEADER.length);
      expect(rows[0][0]).toBe(tricky.name);
      expect(rows[0][3]).toBe(tricky.company);
      expect(rows[0][5]).toBe(tricky.message);
    });

    it("stops lead text from running as a spreadsheet formula", async () => {
      await seed(
        makeLead({
          name: '=HYPERLINK("http://evil.example","Click me")',
          email: "@evil.example",
          company: "+SUM(1,2)",
          message: "-2+3",
        }),
        makeLead({ name: "\t=1+1", company: "\r=1+1", message: "Safe = text" }),
      );

      // Newest first, so the second lead seeded is the first row.
      const [tabAndReturn, formulas] = await exportRows();

      expect(formulas[0]).toBe(`'=HYPERLINK("http://evil.example","Click me")`);
      expect(formulas[1]).toBe("'@evil.example");
      expect(formulas[3]).toBe("'+SUM(1,2)");
      expect(formulas[5]).toBe("'-2+3");
      expect(tabAndReturn[0]).toBe("'\t=1+1");
      expect(tabAndReturn[3]).toBe("'\r=1+1");
      expect(tabAndReturn[5]).toBe("Safe = text");
    });
  });

  describe("empty exports", () => {
    it("return a valid CSV with only the header row when there are no leads", async () => {
      const { status, headers, text } = await requestExport();

      expect(status).toBe(200);
      expect(headers.get("content-type")).toBe("text/csv; charset=utf-8");
      expect(headers.get("content-disposition")).toMatch(/^attachment; filename="/);
      expect(text).toBe(BOM + HEADER_LINE);
    });

    it("return only the header row when no lead matches the filters", async () => {
      await seed(makeLead({ status: "new" }));

      const { status, text } = await requestExport("?status=lost");

      expect(status).toBe(200);
      expect(text).toBe(BOM + HEADER_LINE);
    });
  });

  describe("query validation", () => {
    it.each([
      ["status=converted", "status must be one of: new, contacted, qualified, lost"],
      ["budget=premium", "budget must be one of: under_50k, 50k_to_1l, 1l_to_5l, 5l_to_10l, over_10l"],
      [`search=${"x".repeat(101)}`, "search must be at most 100 characters"],
    ])("rejects ?%s with a JSON 400", async (query, message) => {
      const { status, headers, text } = await requestExport(`?${query}`);
      const body = JSON.parse(text);

      expect(status).toBe(400);
      expect(headers.get("content-type")).toContain("application/json");
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(Object.values(body.error.details ?? {}).flat()).toContain(message);
    });

    it.each(["page=2", "limit=10", "search[$ne]=x"])(
      "rejects the unknown parameter ?%s, since the export has no paging",
      async (query) => {
        const { status } = await requestExport(`?${query}`);

        expect(status).toBe(400);
      },
    );

    it("rejects a repeated parameter", async () => {
      const { status, text } = await requestExport("?status=new&status=lost");

      expect(status).toBe(400);
      expect(JSON.parse(text).error.message).toBe('Query parameter "status" must only be given once');
    });
  });
});
