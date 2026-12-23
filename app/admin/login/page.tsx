import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { ArrowLeftIcon, LockClosedIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { Logo } from "@/components/ui/logo";
import { ADMIN_HOME_PATH } from "@/lib/auth/paths";
import { getAdminSession, SESSION_DURATION_SECONDS } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Admin sign in | LeadDesk",
};

const SESSION_HOURS = SESSION_DURATION_SECONDS / 3600;

export default function AdminLoginPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-ops-canvas px-4 py-12 text-ops-ink sm:px-6">
      <main className="ops-enter w-full max-w-sm">
        <Logo className="justify-center" />

        <div className="mt-8 rounded-xl border border-ops-line bg-ops-surface p-6 shadow-[0_1px_2px_rgba(23,26,31,0.04)] sm:p-8">
          <span className="flex size-11 items-center justify-center rounded-lg border border-ops-line bg-ops-alt text-ops-accent">
            <LockClosedIcon className="size-5" />
          </span>
          <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ops-ink">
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
          className="mx-auto mt-4 flex w-fit items-center gap-1.5 rounded text-sm font-medium text-ops-secondary transition-colors duration-150 hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent"
        >
          <ArrowLeftIcon className="size-4" />
          Back to the enquiry form
        </Link>
      </main>

      {/* Reads the session cookie, so it runs at request time while the form above is prerendered. */}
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
