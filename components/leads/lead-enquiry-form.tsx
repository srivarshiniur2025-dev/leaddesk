"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { PUBLIC_SUCCESS_PATH } from "@/lib/auth/paths";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-controls";
import { FormField } from "@/components/ui/form-field";
import {
  ArrowRightIcon,
  InboxIcon,
  PaperPlaneIcon,
  PhoneIcon,
  UsersIcon,
} from "@/components/ui/icons";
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

function IconField({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ops-muted">
        {icon}
      </span>
      {children}
    </div>
  );
}

export function LeadEnquiryForm({
  layout = "stacked",
}: {
  layout?: "stacked" | "inline";
}) {
  const router = useRouter();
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
    mode: "onTouched",
  });

  async function onSubmit(values: LeadEnquiryInput) {
    setSubmission({ status: "idle" });

    const result = await submitLeadEnquiry(values);

    if (result.ok) {
      reset(DEFAULT_VALUES);
      router.push(PUBLIC_SUCCESS_PATH);
      return;
    }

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
      className="space-y-4"
    >
      <FormField id="name" label="Full name" required layout={layout} error={errors.name?.message}>
        {(control) => (
          <IconField icon={<UsersIcon className="size-4" />}>
            <Input
              {...control}
              {...register("name")}
              type="text"
              autoComplete="name"
              placeholder="Your name"
              className="pl-10"
            />
          </IconField>
        )}
      </FormField>

      <FormField id="email" label="Email address" required layout={layout} error={errors.email?.message}>
        {(control) => (
          <IconField icon={<InboxIcon className="size-4" />}>
            <Input
              {...control}
              {...register("email")}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@company.com"
              className="pl-10"
            />
          </IconField>
        )}
      </FormField>

      <FormField
        id="phone"
        label="Phone number"
        required
        hint="10-digit Indian mobile number"
        layout={layout}
        error={errors.phone?.message}
      >
        {(control) => (
          <IconField icon={<PhoneIcon className="size-4" />}>
            <Input
              {...control}
              {...register("phone")}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              placeholder="9876543210"
              className="pl-10"
            />
          </IconField>
        )}
      </FormField>

      <FormField id="company" label="Company name" required layout={layout} error={errors.company?.message}>
        {(control) => (
          <IconField icon={<UsersIcon className="size-4" />}>
            <Input
              {...control}
              {...register("company")}
              type="text"
              autoComplete="organization"
              placeholder="Your company"
              className="pl-10"
            />
          </IconField>
        )}
      </FormField>

      <FormField id="budget" label="Project budget" required layout={layout} error={errors.budget?.message}>
        {(control) => (
          <Select {...control} {...register("budget")}>
            <option value="" disabled>
              Select your budget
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
        label="Tell us about your project"
        required
        hint="Tell us what you need, your timeline and any other useful details."
        layout="stacked"
        error={errors.message?.message}
      >
        {(control) => (
          <Textarea
            {...control}
            {...register("message")}
            rows={5}
            maxLength={2000}
            placeholder="Describe your idea, requirements and goals..."
          />
        )}
      </FormField>

      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      {submission.status === "error" && (
        <Alert variant="error" title="Your enquiry was not sent">
          {submission.message}
        </Alert>
      )}

      <Button
        type="submit"
        variant="cta"
        isLoading={isSubmitting}
        loadingText="Sending enquiry…"
        className="w-full"
      >
        <PaperPlaneIcon className="size-4" />
        Send enquiry
        {!isSubmitting && <ArrowRightIcon className="size-4" />}
      </Button>
    </form>
  );
}
