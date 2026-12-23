import { MongoServerError } from "mongodb";
import { notFound } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { leadEnquirySchema } from "@/lib/validation/lead.schema";

describe("successResponse", () => {
  it("wraps data in a success envelope", async () => {
    const response = successResponse({ id: "1" }, 201);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      success: true,
      data: { id: "1" },
    });
  });
});

describe("handleApiError", () => {
  it("re-throws Next.js's internal signals instead of turning them into a 500", () => {
    let signal: unknown;
    try {
      notFound();
    } catch (error) {
      signal = error;
    }

    expect(() => handleApiError(signal)).toThrow(signal as Error);
  });

  it("uses the status, code and message of an AppError", async () => {
    const response = handleApiError(new NotFoundError("Lead not found"));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "Lead not found" },
    });
  });

  it("includes field errors from a ValidationError", async () => {
    const response = handleApiError(
      new ValidationError("Invalid lead", { email: ["Required"] }),
    );

    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toEqual({
      email: ["Required"],
    });
  });

  it("converts a ZodError into a 400 with field errors", async () => {
    const result = leadEnquirySchema.safeParse({ name: "", email: "bad" });
    expect(result.success).toBe(false);

    const response = handleApiError(result.error);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(body.error.details)).toEqual(
      expect.arrayContaining(["name", "email"]),
    );
  });

  it("converts a MongoDB duplicate key error into a 409", async () => {
    const duplicateKeyError = new MongoServerError({
      message: "E11000 duplicate key error",
      code: 11000,
    });

    const response = handleApiError(duplicateKeyError);

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("CONFLICT");
  });

  it("hides the details of unexpected errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = handleApiError(
      new Error("connection string mongodb+srv://user:secret@host"),
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(body)).not.toContain("secret");
  });
});
