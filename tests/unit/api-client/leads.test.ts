import { beforeEach, describe, expect, it, vi } from "vitest";
import { LEADS_ENDPOINT, submitLeadEnquiry } from "@/lib/api-client/leads";
import type { LeadEnquiryInput } from "@/lib/validation/lead.schema";

const enquiry: LeadEnquiryInput = {
  name: "Asha Rao",
  email: "asha@example.com",
  phone: "9876543210",
  company: "Acme Pvt. Ltd.",
  budget: "1l_to_5l",
  message: "We need a CRM integration.",
  website: "",
};

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("submitLeadEnquiry", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("POSTs the enquiry as JSON, always including the honeypot field", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { id: "1" } }, 201));

    await submitLeadEnquiry({ ...enquiry, website: undefined });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(LEADS_ENDPOINT);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({ ...enquiry, website: "" });
  });

  it("reports success when the API responds with success: true", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { id: "1" } }, 201));

    await expect(submitLeadEnquiry(enquiry)).resolves.toEqual({ ok: true });
  });

  it("does not treat a 200 response without a success body as success", async () => {
    fetchMock.mockResolvedValue(new Response("<html></html>", { status: 200 }));

    const result = await submitLeadEnquiry(enquiry);

    expect(result.ok).toBe(false);
  });

  it("returns the API's error message and field errors", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request data",
            details: { phone: ["Enter a valid phone number"] },
          },
        },
        400,
      ),
    );

    await expect(submitLeadEnquiry(enquiry)).resolves.toEqual({
      ok: false,
      message: "Invalid request data",
      fieldErrors: { phone: ["Enter a valid phone number"] },
    });
  });

  it("explains that the service is unavailable when the endpoint does not exist", async () => {
    fetchMock.mockResolvedValue(
      new Response("<!DOCTYPE html><title>404</title>", {
        status: 404,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const result = await submitLeadEnquiry(enquiry);

    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("service is unavailable"),
    });
  });

  it("returns a generic message for server errors without a JSON body", async () => {
    fetchMock.mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(submitLeadEnquiry(enquiry)).resolves.toEqual({
      ok: false,
      message: "Something went wrong on our side. Please try again later.",
    });
  });

  it("handles network failures without throwing", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await submitLeadEnquiry(enquiry);

    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("couldn't reach the server"),
    });
  });

  it("handles a request timeout without throwing", async () => {
    fetchMock.mockRejectedValue(new DOMException("Timed out", "TimeoutError"));

    const result = await submitLeadEnquiry(enquiry);

    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining("took too long"),
    });
  });
});
