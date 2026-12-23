import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { OperationsDashboard } from "@/components/operations/operations-dashboard";
import { requireAdminSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Operations | LeadDesk",
};

// Same pattern as the dashboard: nothing renders until the session is verified,
// and all data is loaded in the browser from admin-only APIs.
export default function AdminOperationsPage() {
  return (
    <Suspense fallback={<OperationsSkeleton />}>
      <OperationsPage />
    </Suspense>
  );
}

async function OperationsPage() {
  await requireAdminSession();
  return (
    <AdminShell>
      <OperationsDashboard />
    </AdminShell>
  );
}

function OperationsSkeleton() {
  return (
    <div className="flex flex-1 bg-ops-canvas" aria-busy="true">
      <div className="hidden w-60 shrink-0 border-r border-ops-line bg-ops-surface lg:block" />
      <div className="flex-1 px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-[1200px] space-y-6">
          <div className="h-9 w-64 rounded-lg bg-ops-line motion-safe:animate-pulse" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-36 rounded-xl border border-ops-line bg-ops-surface" />
            ))}
          </div>
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}
