import type { Metadata } from "next";
import { LeadEnquiryForm } from "@/components/leads/lead-enquiry-form";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = {
  title: "Send an enquiry | LeadDesk",
  description:
    "Tell us about your project and budget, and our team will get back to you.",
};

const NEXT_STEPS = [
  {
    title: "We review your enquiry",
    description: "Your requirements and budget go straight to our team.",
  },
  {
    title: "We get in touch",
    description:
      "Someone from our team contacts you by email or phone to understand your needs.",
  },
  {
    title: "You receive a clear proposal",
    description: "We share scope, timeline and cost so you can decide with confidence.",
  },
];

export default function EnquiryPage() {
  return (
    <div className="flex flex-1 flex-col bg-ops-canvas text-ops-ink">
      <header className="border-b border-ops-line bg-ops-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6 lg:px-8">
          <Logo />
        </div>
      </header>

      <main className="ops-enter mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-5 lg:gap-16 lg:px-8 lg:py-16">
        <section className="lg:col-span-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ops-muted">Get in touch</p>
          <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.02em] text-balance text-ops-ink sm:text-4xl">
            Tell us about your project
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-[1.6] text-ops-secondary">
            Share a few details about your business and budget. We&apos;ll use
            them to understand your needs and respond with the right next step.
          </p>

          <h2 className="mt-10 text-lg font-semibold tracking-[-0.01em] text-ops-ink">
            What happens next
          </h2>
          <ol className="mt-5 space-y-5">
            {NEXT_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-ops-line bg-ops-surface text-sm font-semibold text-ops-accent"
                >
                  {index + 1}
                </span>
                <div>
                  <p className="font-medium text-ops-ink">{step.title}</p>
                  <p className="mt-1 text-sm leading-6 text-ops-secondary">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="enquiry-form-heading" className="lg:col-span-3">
          <div className="rounded-xl border border-ops-line bg-ops-surface p-6 shadow-[0_1px_2px_rgba(23,26,31,0.04)] sm:p-8">
            <h2
              id="enquiry-form-heading"
              className="text-lg font-semibold tracking-[-0.01em] text-ops-ink"
            >
              Send an enquiry
            </h2>
            <p className="mt-1 mb-6 text-sm text-ops-secondary">
              All fields marked <span className="text-ops-danger">*</span> are
              required.
            </p>
            <LeadEnquiryForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-ops-line bg-ops-surface">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-ops-secondary sm:px-6 lg:px-8">
          LeadDesk
        </p>
      </footer>
    </div>
  );
}
