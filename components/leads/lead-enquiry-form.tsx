"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormField } from "@/components/ui/form-field";
import { submitLeadEnquiry } from "@/lib/api-client/leads";
import {
  leadEnquirySchema,
  type LeadEnquiryFormValues,
  type LeadEnquiryInput,
} from "@/lib/validation/lead.schema";
import { LEAD_BUDGET_LABELS, LEAD_BUDGETS } from "@/types/lead";

const DEFAULT_VALUES: LeadEnquiryFormValues = {
  name: "",
  email: "",
  phone: "",
  company: "",
  budget: "",
  message: "",
  website: "",
};

const VISIBLE_FIELDS = [
  "name",
  "email",
  "phone",
  "company",
  "budget",
  "message",
] as const;

type SubmissionState =
  | { status: "idle" }
  | { status: "success" }
  | { status: "error"; message: string };

export function LeadEnquiryForm() {
  const [submission, setSubmission] = useState<SubmissionState>({
    status: "idle",
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LeadEnquiryFormValues, unknown, LeadEnquiryInput>({
    resolver: zodResolver(leadEnquirySchema),
    defaultValues: DEFAULT_VALUES,
    // Validate a field when the user leaves it, then re-check on every change.
    mode: "onTouched",
  });

  // Only runs when browser-side validation passes. React Hook Form sets
  // `isSubmitting` for as long as this promise is pending.
  async function onSubmit(values: LeadEnquiryInput) {
    setSubmission({ status: "idle" });

    const result = await submitLeadEnquiry(values);

    if (result.ok) {
      reset(DEFAULT_VALUES);
      setSubmission({ status: "success" });
      return;
    }

    // Show server-side field errors next to the matching inputs.
    for (const field of VISIBLE_FIELDS) {
      const message = result.fieldErrors?.[field]?.[0];
      if (message) {
        setError(field, { type: "server", message });
      }
    }

    setSubmission({ status: "error", message: result.message });
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      aria-busy={isSubmitting}
      className="space-y-6"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="name" label="Full name" required error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              {...register("name")}
              type="text"
              autoComplete="name"
              placeholder="Priya Sharma"
            />
          )}
        </FormField>

        <FormField id="email" label="Email address" required error={errors.email?.message}>
          {(control) => (
            <Input
              {...control}
              {...register("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="priya@company.com"
            />
          )}
        </FormField>

        <FormField
          id="phone"
          label="Phone number"
          required
          hint="10-digit Indian mobile number"
          error={errors.phone?.message}
        >
          {(control) => (
            <Input
              {...control}
              {...register("phone")}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              placeholder="9876543210"
            />
          )}
        </FormField>

        <FormField id="company" label="Company name" required error={errors.company?.message}>
          {(control) => (
            <Input
              {...control}
              {...register("company")}
              type="text"
              autoComplete="organization"
              placeholder="Acme Pvt. Ltd."
            />
          )}
        </FormField>

        <FormField
          id="budget"
          label="Budget"
          required
          error={errors.budget?.message}
          className="sm:col-span-2"
        >
          {(control) => (
            <Select {...control} {...register("budget")}>
              <option value="" disabled>
                Select a budget range
              </option>
              {LEAD_BUDGETS.map((budget) => (
                <option key={budget} value={budget}>
                  {LEAD_BUDGET_LABELS[budget]}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <FormField
          id="message"
          label="Message"
          required
          hint="Tell us what you need, your timeline and any other useful details."
          error={errors.message?.message}
          className="sm:col-span-2"
        >
          {(control) => (
            <Textarea {...control} {...register("message")} rows={5} maxLength={2000} />
          )}
        </FormField>
      </div>

      {/* Honeypot: moved off-screen rather than display:none (which some bots
          skip), hidden from assistive technology and removed from the tab order. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      {submission.status === "success" && (
        <Alert variant="success" title="Thank you! Your enquiry has been sent.">
          Our team will review your requirements and get back to you soon.
        </Alert>
      )}

      {submission.status === "error" && (
        <Alert variant="error" title="Your enquiry was not sent">
          {submission.message}
        </Alert>
      )}

      <Button
        type="submit"
        isLoading={isSubmitting}
        loadingText="Sending enquiry…"
        className="w-full sm:w-auto"
      >
        Send enquiry
      </Button>
    </form>
  );
}
