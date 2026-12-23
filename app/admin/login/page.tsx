import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { AmbientBackground, GlassCube } from "@/components/ui/ambient-background";
import { ArrowLeftIcon, LockClosedIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { ADMIN_HOME_PATH } from "@/lib/auth/paths";
import { getAdminSession, SESSION_DURATION_SECONDS } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Admin sign in | LeadDesk",
};

const SESSION_HOURS = SESSION_DURATION_SECONDS / 3600;

export default function AdminLoginPage() {
  return (
    <div className="relative flex flex-1 flex-col bg-ops-canvas text-ops-ink">
      <AmbientBackground />
      <PublicHeader />
      <main className="ops-enter relative z-10 mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <GlassCube compact className="mx-auto mb-6" />
        <div className="ops-feature p-6 sm:p-8">
          <span className="flex size-11 items-center justify-center rounded-[10px] border border-ops-line bg-ops-alt text-ops-accent">
            <LockClosedIcon className="size-5" />
          </span>
          <h1 className="ops-h1 mt-4 text-ops-ink">
            Sign in to the admin dashboard
          </h1>
          <p className="mt-2 mb-6 text-sm leading-relaxed text-ops-secondary">
            Enter the admin password to view and manage leads.
          </p>
          <AdminLoginForm />
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-ops-secondary">
          <ShieldCheckIcon className="size-4 shrink-0" />
          Authorised staff only. Sessions expire after {SESSION_HOURS} hours.
        </p>

        <Link
          href="/"
          className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded text-sm font-medium text-ops-secondary transition-colors duration-150 hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-focus"
        >
          <ArrowLeftIcon className="size-4" />
          Back to Home
        </Link>
      </main>
      <div className="relative z-10">
        <PublicFooter />
      </div>

      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
    </div>
  );
}

async function RedirectIfSignedIn() {
  if (await getAdminSession()) {
    redirect(ADMIN_HOME_PATH);
  }
  return null;
}
