import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADMIN_LEADS_EXPORT_ENDPOINT,
  buildLeadExportUrl,
  downloadLeadsCsv,
} from "@/lib/api-client/admin-leads";

const fetchMock = vi.fn<typeof fetch>();

function csvResponse(body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/csv; charset=utf-8", ...headers },
  });
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("buildLeadExportUrl", () => {
  it("sends the applied filters and nothing about paging", () => {
    const url = new URL(
      buildLeadExportUrl({ search: "arun kumar", budget: "1l_to_5l", status: "new" }),
      "http://localhost",
    );

    expect(url.pathname).toBe(ADMIN_LEADS_EXPORT_ENDPOINT);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      search: "arun kumar",
      budget: "1l_to_5l",
      status: "new",
    });
  });

  it("leaves out filters that aren't set", () => {
    expect(buildLeadExportUrl({})).toBe(ADMIN_LEADS_EXPORT_ENDPOINT);
    expect(buildLeadExportUrl({ status: "lost" })).toBe(`${ADMIN_LEADS_EXPORT_ENDPOINT}?status=lost`);
  });
});

describe("downloadLeadsCsv", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("requests the CSV for the given filters from the server", async () => {
    fetchMock.mockResolvedValue(csvResponse("name\r\n"));

    await downloadLeadsCsv({ search: "arun", status: "contacted" });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${ADMIN_LEADS_EXPORT_ENDPOINT}?search=arun&status=contacted`);
    expect(init?.method ?? "GET").toBe("GET");
    expect(new Headers(init?.headers).get("Accept")).toBe("text/csv");
  });

  it("returns the file and the filename chosen by the server", async () => {
    fetchMock.mockResolvedValue(
      csvResponse('"name"\r\n"Asha"\r\n', {
        "Content-Disposition": 'attachment; filename="leaddesk-leads-2026-12-22.csv"',
      }),
    );

    const result = await downloadLeadsCsv({});

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.filename).toBe("leaddesk-leads-2026-12-22.csv");
    expect(await result.data.blob.text()).toBe('"name"\r\n"Asha"\r\n');
  });

  it("falls back to a default filename when the server doesn't name the file", async () => {
    fetchMock.mockResolvedValue(csvResponse("name\r\n"));

    const result = await downloadLeadsCsv({});

    expect(result.ok && result.data.filename).toBe("leaddesk-leads.csv");
  });

  it("reports an expired session with its status, so the dashboard can send the admin to sign in", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: { code: "UNAUTHORIZED", message: "Your session has expired. Please sign in again." },
        },
        401,
      ),
    );

    await expect(downloadLeadsCsv({})).resolves.toEqual({
      ok: false,
      status: 401,
      message: "Your session has expired. Please sign in again.",
    });
  });

  it("returns the API's validation message", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request data",
            details: { status: ["status must be one of: new, contacted, qualified, lost"] },
          },
        },
        400,
      ),
    );

    const result = await downloadLeadsCsv({});

    expect(result).toMatchObject({ ok: false, status: 400, message: "Invalid request data" });
  });

  it("does not treat a successful response that isn't CSV as a download", async () => {
    fetchMock.mockResolvedValue(
      new Response("<!DOCTYPE html>", { status: 200, headers: { "Content-Type": "text/html" } }),
    );

    const result = await downloadLeadsCsv({});

    expect(result.ok).toBe(false);
  });

  it("returns a generic message for server errors without a JSON body", async () => {
    fetchMock.mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(downloadLeadsCsv({})).resolves.toEqual({
      ok: false,
      status: 502,
      message: "Something went wrong on our side. Please try again.",
    });
  });

  it("handles network failures without throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await downloadLeadsCsv({});

    expect(result).toMatchObject({ ok: false, status: null });
    expect(!result.ok && result.message).toContain("couldn't reach the server");
  });
});
