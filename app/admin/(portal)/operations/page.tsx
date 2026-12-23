import type { Metadata } from "next";
import Link from "next/link";
import { OperationsDashboard } from "@/components/operations/operations-dashboard";
import {
  ADMIN_AUTOMATIONS_PATH,
  ADMIN_JOBS_PATH,
  ADMIN_SETTINGS_PATH,
  ADMIN_WEBHOOKS_PATH,
} from "@/lib/auth/paths";

export const metadata: Metadata = {
  title: "Operations | LeadDesk",
};

export default function AdminOperationsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Link href={ADMIN_WEBHOOKS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Webhooks
        </Link>
        <Link href={ADMIN_JOBS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Scheduled Jobs
        </Link>
        <Link href={ADMIN_AUTOMATIONS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Automations
        </Link>
        <Link href={ADMIN_SETTINGS_PATH} className="inline-flex min-h-11 items-center rounded-[10px] border border-ops-line px-4 text-sm font-semibold hover:bg-ops-alt">
          View Settings
        </Link>
      </div>
      <OperationsDashboard />
    </div>
  );
}
