import type { Metadata } from "next";
import { LeadEnquiryForm } from "@/components/leads/lead-enquiry-form";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { AmbientBackground, GlassCube } from "@/components/ui/ambient-background";
import { MagnifyingGlassIcon, PhoneIcon, SparklesIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "LeadDesk",
  description:
    "Tell us about your project and budget, and our team will get back to you.",
};

const NEXT_STEPS = [
  {
    title: "We review your requirements",
    description: "Your requirements and budget go straight to our team.",
    Icon: MagnifyingGlassIcon,
  },
  {
    title: "We connect with you",
    description: "Someone from our team contacts you by email or phone to understand your needs.",
    Icon: PhoneIcon,
  },
  {
    title: "You receive a tailored proposal",
    description: "We share scope, timeline and cost so you can decide with confidence.",
    Icon: SparklesIcon,
  },
];

export default function EnquiryPage() {
  return (
    <div className="relative flex flex-1 flex-col overflow-x-hidden bg-ops-canvas text-ops-ink">
      <AmbientBackground />
      <PublicHeader />

      <main className="relative z-10 flex-1">
        <section className="ops-enter mx-auto grid w-full max-w-[1440px] items-center gap-10 px-4 py-10 sm:px-7 lg:grid-cols-[0.5fr_0.45fr] lg:gap-12 lg:py-14">
          <div>
            <p className="ops-eyebrow-marketing">Your next big idea starts here</p>
            <h1 className="ops-display mt-5 text-balance">
              Great ideas deserve
              <span className="ops-heading-gradient block">great execution.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-[1.5] text-ops-secondary">
              Tell us what you&apos;re building. We&apos;ll help you take the next step.
            </p>
            <GlassCube className="mt-6 hidden lg:block" />
            <ol className="mt-8 grid divide-y divide-ops-line-subtle sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {NEXT_STEPS.map(({ title, Icon }, index) => (
                <li key={title} className="flex items-center gap-3 py-3 text-sm sm:px-4 sm:first:pl-0 sm:last:pr-0">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-ops-line bg-[#8f43e3]/20 text-[#c084fc]">
                    <Icon className="size-[18px]" />
                  </span>
                  <span>
                    <span className="sr-only">Step {index + 1}: </span>
                    {title}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <section
            id="enquiry"
            aria-labelledby="enquiry-form-heading"
            className="ops-feature p-6 sm:p-8"
          >
            <h2 id="enquiry-form-heading" className="ops-h2">
              Let&apos;s build together.
            </h2>
            <p className="mt-1 mb-6 text-sm text-ops-secondary">Share your project details.</p>
            <LeadEnquiryForm layout="inline" />
          </section>
        </section>

        <section
          id="how-it-works"
          className="mx-auto w-full max-w-[1440px] scroll-mt-24 px-4 py-12 sm:px-7"
        >
          <h2 className="ops-h2">How it works</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {NEXT_STEPS.map((step, index) => (
              <li key={step.title} className="ops-glass p-5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-ops-alt text-sm font-semibold text-ops-accent">
                  {index + 1}
                </span>
                <p className="ops-h3 mt-4 text-ops-ink">{step.title}</p>
                <p className="mt-2 text-sm leading-6 text-ops-secondary">{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="contact"
          className="mx-auto w-full max-w-[1440px] scroll-mt-24 px-4 py-12 sm:px-7"
        >
          <div className="ops-glass p-6 sm:p-8">
            <h2 className="ops-h2">Contact</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-ops-secondary">
              LeadDesk does not publish a separate public phone number or inbox on
              this site. After you submit the enquiry form, the team uses the email
              address and phone number you provide to get in touch.
            </p>
            <a
              href="#enquiry"
              className="mt-5 inline-flex min-h-11 items-center rounded-[10px] border border-ops-line bg-ops-input px-4 text-[13px] font-semibold text-ops-ink hover:bg-ops-alt"
            >
              Go to the enquiry form
            </a>
          </div>
        </section>
      </main>

      <div className="relative z-10">
        <PublicFooter />
      </div>
    </div>
  );
}
