import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { AmbientBackground, GlassCube } from "@/components/ui/ambient-background";

export const metadata: Metadata = {
  title: "Enquiry sent | LeadDesk",
};

export default function SuccessPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-ops-canvas text-ops-ink">
      <AmbientBackground />
      <PublicHeader />
      <main className="ops-enter relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-16">
        <GlassCube compact className="mx-auto mb-6" />
        <div className="ops-feature p-8">
          <p className="ops-eyebrow">Enquiry received</p>
          <h1 className="ops-h1 mt-3">Thank you. Your enquiry has been sent.</h1>
          <p className="mt-4 text-sm leading-6 text-ops-secondary">
            Our team will review your requirements and budget, then contact you by
            email or phone to understand your needs and share a clear next step.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/"
              className="ops-btn-primary inline-flex min-h-11 items-center justify-center rounded-[10px] px-5 text-[13px] font-semibold text-white"
            >
              Back to Home
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-ops-line bg-ops-input px-5 text-[13px] font-semibold text-ops-ink hover:bg-ops-alt"
            >
              Submit Another Enquiry
            </Link>
          </div>
        </div>
      </main>
      <div className="relative z-10">
        <PublicFooter />
      </div>
    </div>
  );
}
