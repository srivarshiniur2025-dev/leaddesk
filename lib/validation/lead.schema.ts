import { z } from "zod";
import {
  LEAD_BUDGETS,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from "@/types/lead";

// This file is imported by both the browser form and the API, so it must not
// import anything server-only.

const INDIAN_MOBILE_PATTERN = /^[6-9]\d{9}$/;

// `abort: true` stops further checks on an empty value, so the user sees
// "Enter your phone number" instead of a second, confusing format error.
function requiredText(requiredMessage: string) {
  return z
    .string({ error: requiredMessage })
    .trim()
    .min(1, { error: requiredMessage, abort: true });
}

export const leadNameSchema = requiredText("Enter your full name").max(
  100,
  "Name must be at most 100 characters",
);

export const leadEmailSchema = requiredText("Enter your email address")
  .toLowerCase()
  .max(254, "Email must be at most 254 characters")
  .pipe(z.email("Enter a valid email address"));

export const leadPhoneSchema = requiredText("Enter your phone number").regex(
  INDIAN_MOBILE_PATTERN,
  "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9",
);

export const leadCompanySchema = requiredText("Enter your company name").max(
  100,
  "Company name must be at most 100 characters",
);

export const leadBudgetSchema = requiredText("Select a budget range").pipe(
  z.enum(LEAD_BUDGETS, { error: "Select a valid budget range" }),
);

export const leadMessageSchema = requiredText("Enter a message").max(
  2000,
  "Message must be at most 2000 characters",
);

export const leadStatusSchema = z.enum(LEAD_STATUSES, {
  error: `Status must be one of: ${LEAD_STATUSES.join(", ")}`,
});

export const leadSourceSchema = z.enum(LEAD_SOURCES, {
  error: "Invalid lead source",
});

/** MongoDB ObjectId as a 24-character hex string, e.g. from a URL parameter. */
export const leadIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid lead id");

/**
 * The public enquiry form and the body of `POST /api/leads`.
 * Status and source are deliberately absent: the server sets them.
 */
export const leadEnquirySchema = z.strictObject({
  name: leadNameSchema,
  email: leadEmailSchema,
  phone: leadPhoneSchema,
  company: leadCompanySchema,
  budget: leadBudgetSchema,
  message: leadMessageSchema,
  // Honeypot: hidden from people, often filled in by bots. Any value is
  // accepted here so a bot gets no signal; the server decides what to do with it.
  website: z.string().max(200).optional(),
});

/** Body of `PATCH /api/leads/[id]`: only the status can be changed. */
export const updateLeadStatusSchema = z.strictObject({
  status: leadStatusSchema,
});

/** What the form holds while the user types (all strings). */
export type LeadEnquiryFormValues = z.input<typeof leadEnquirySchema>;
/** What validation produces: trimmed, lowercased email, typed budget. */
export type LeadEnquiryInput = z.output<typeof leadEnquirySchema>;
export type UpdateLeadStatusInput = z.infer<typeof updateLeadStatusSchema>;
