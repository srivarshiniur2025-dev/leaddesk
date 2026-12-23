import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SignOutButton } from "@/components/admin/sign-out-button";
import { ADMIN_HOME_PATH, ADMIN_OPERATIONS_PATH } from "@/lib/auth/paths";
import { requireAdminSession, SESSION_DURATION_SECONDS } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Settings | LeadDesk",
};

function configured(name: string): string {
  return process.env[name]?.trim() ? "Configured" : "Not configured";
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-ops-secondary">Loading settings…</p>}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  const session = await requireAdminSession();

  return (
    <div className="space-y-6">
      <div>
        <p className="ops-eyebrow">System</p>
        <h1 className="ops-h1 mt-2">Settings</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ops-secondary">
          This page shows whether required configuration is present. Secret values are never displayed.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href={ADMIN_HOME_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          Back to Overview
        </Link>
        <Link href={ADMIN_OPERATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Operations
        </Link>
      </div>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Account information</h2>
        <p className="mt-2 text-sm text-ops-secondary">Signed in as the single LeadDesk administrator.</p>
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Security information</h2>
        <p className="mt-2 text-sm text-ops-secondary">
          Admin access uses a password checked against a stored hash. The password and hash are not shown here.
        </p>
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Session information</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-ops-secondary">Role</dt>
            <dd>{session.role}</dd>
          </div>
          <div>
            <dt className="text-ops-secondary">Session expires</dt>
            <dd>
              <time dateTime={session.expiresAt.toISOString()}>{session.expiresAt.toISOString()}</time>
            </dd>
          </div>
          <div>
            <dt className="text-ops-secondary">Session length</dt>
            <dd>{SESSION_DURATION_SECONDS / 3600} hours</dd>
          </div>
        </dl>
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Application configuration status</h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li>Database connection: {configured("MONGODB_URI")}</li>
          <li>Database name: {configured("MONGODB_DB_NAME")}</li>
          <li>Session signing: {configured("SESSION_SECRET")}</li>
          <li>Admin password hash: {configured("ADMIN_PASSWORD_HASH")}</li>
          <li>Rate limiting: {process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ? "Configured" : "Not configured"}</li>
        </ul>
      </section>

      <section className="ops-glass p-5">
        <h2 className="ops-h3">Integration configuration status</h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li>Webhook destination: {configured("WEBHOOK_URL")}</li>
          <li>Webhook signing: {configured("WEBHOOK_SIGNING_SECRET")}</li>
          <li>Scheduled job secret: {configured("CRON_SECRET")}</li>
        </ul>
      </section>

      <SignOutButton />
    </div>
  );
}
