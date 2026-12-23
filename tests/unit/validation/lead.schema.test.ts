import { describe, expect, it } from "vitest";
import {
  leadEnquirySchema,
  leadIdSchema,
  updateLeadStatusSchema,
} from "@/lib/validation/lead.schema";

const validEnquiry = {
  name: "Asha Rao",
  email: "asha@example.com",
  phone: "9876543210",
  company: "Acme Pvt. Ltd.",
  budget: "1l_to_5l",
  message: "We need a CRM integration.",
  website: "",
};

function firstErrorFor(input: unknown, field: string): string | undefined {
  const result = leadEnquirySchema.safeParse(input);
  return result.error?.issues.find((issue) => issue.path[0] === field)?.message;
}

describe("leadEnquirySchema", () => {
  it("accepts a valid enquiry", () => {
    expect(leadEnquirySchema.parse(validEnquiry)).toEqual(validEnquiry);
  });

  it("trims text and normalises the email to lowercase", () => {
    const result = leadEnquirySchema.parse({
      ...validEnquiry,
      name: "  Asha Rao  ",
      email: "  Asha@Example.COM ",
      company: "  Acme  ",
    });

    expect(result.name).toBe("Asha Rao");
    expect(result.email).toBe("asha@example.com");
    expect(result.company).toBe("Acme");
  });

  it.each([
    ["name", "Enter your full name"],
    ["email", "Enter your email address"],
    ["phone", "Enter your phone number"],
    ["company", "Enter your company name"],
    ["budget", "Select a budget range"],
    ["message", "Enter a message"],
  ])("rejects an empty %s with a single clear message", (field, message) => {
    const result = leadEnquirySchema.safeParse({ ...validEnquiry, [field]: "   " });
    const fieldIssues = result.error?.issues.filter((issue) => issue.path[0] === field);

    expect(fieldIssues?.map((issue) => issue.message)).toEqual([message]);
  });

  it("rejects an invalid email address", () => {
    expect(firstErrorFor({ ...validEnquiry, email: "asha@" }, "email")).toBe(
      "Enter a valid email address",
    );
  });

  it.each(["6000000000", "7123456789", "8123456789", "9123456789"])(
    "accepts the Indian mobile number %s",
    (phone) => {
      expect(leadEnquirySchema.safeParse({ ...validEnquiry, phone }).success).toBe(true);
    },
  );

  it.each([
    ["starting with 5", "5123456789"],
    ["with 9 digits", "987654321"],
    ["with 11 digits", "98765432101"],
    ["with a country code", "+919876543210"],
    ["with letters", "98765abcde"],
    ["with spaces", "98765 43210"],
  ])("rejects a phone number %s", (_label, phone) => {
    expect(firstErrorFor({ ...validEnquiry, phone }, "phone")).toBe(
      "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9",
    );
  });

  it("rejects a budget that is not one of the allowed values", () => {
    expect(
      firstErrorFor({ ...validEnquiry, budget: "Below ₹50,000" }, "budget"),
    ).toBe("Select a valid budget range");
  });

  it("accepts a filled honeypot so bots get no validation signal", () => {
    const result = leadEnquirySchema.safeParse({
      ...validEnquiry,
      website: "https://spam.example",
    });

    expect(result.success).toBe(true);
  });

  it("rejects unknown fields so clients cannot set server-controlled values", () => {
    const result = leadEnquirySchema.safeParse({ ...validEnquiry, status: "converted" });

    expect(result.success).toBe(false);
  });
});

describe("updateLeadStatusSchema", () => {
  it.each(["new", "contacted", "qualified", "lost"])("accepts %s", (status) => {
    expect(updateLeadStatusSchema.parse({ status })).toEqual({ status });
  });

  it.each([["converted"], ["archived"], ["NEW"], [""], [null]])("rejects %j", (status) => {
    const result = updateLeadStatusSchema.safeParse({ status });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Status must be one of: new, contacted, qualified, lost",
    );
  });

  it("rejects a missing status and any other field", () => {
    expect(updateLeadStatusSchema.safeParse({}).success).toBe(false);
    expect(
      updateLeadStatusSchema.safeParse({ status: "contacted", name: "Changed" }).success,
    ).toBe(false);
  });
});

describe("leadIdSchema", () => {
  it("accepts a 24-character hex ObjectId string", () => {
    expect(leadIdSchema.safeParse("507f1f77bcf86cd799439011").success).toBe(
      true,
    );
  });

  it("rejects anything else", () => {
    expect(leadIdSchema.safeParse("123").success).toBe(false);
    expect(leadIdSchema.safeParse("zzzzzzzzzzzzzzzzzzzzzzzz").success).toBe(
      false,
    );
  });
});
