import Link from "next/link";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { AmbientBackground } from "@/components/ui/ambient-background";

export default function NotFound() {
  return (
    <div className="relative flex flex-1 flex-col bg-ops-canvas text-ops-ink">
      <AmbientBackground />
      <PublicHeader />
      <main className="ops-enter relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-16">
        <div className="ops-glass p-8">
          <h1 className="ops-h1">Page not found</h1>
          <p className="mt-3 text-sm leading-6 text-ops-secondary">
            That address is not part of LeadDesk. Use the links below to get back to a known page.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className="ops-btn-primary inline-flex min-h-11 items-center rounded-[10px] px-5 text-sm font-semibold text-white">
              Home
            </Link>
            <Link href="/admin" className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-5 text-sm font-semibold">
              Admin overview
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
