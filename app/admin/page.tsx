import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { LeadsDashboard } from "@/components/admin/leads-dashboard";
import { requireAdminSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Dashboard | LeadDesk",
};

// Nothing is rendered until the session is verified, so the prerendered
// shell contains only the loading placeholder. Lead data is then loaded in
// the browser from GET /api/leads, which checks the session again.
export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboard />
    </Suspense>
  );
}

async function AdminDashboard() {
  await requireAdminSession();

  return (
    <AdminShell>
      <LeadsDashboard />
    </AdminShell>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-1 bg-ops-canvas" aria-busy="true">
      <div className="hidden w-60 shrink-0 border-r border-ops-line bg-ops-surface lg:block" />
      <div className="flex-1 px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-[1200px] space-y-6">
          <div className="h-9 w-48 rounded-lg bg-ops-line motion-safe:animate-pulse" />
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="h-24 rounded-xl border border-ops-line bg-ops-surface motion-safe:animate-pulse"
              />
            ))}
          </div>
          <div className="h-96 rounded-xl border border-ops-line bg-ops-surface motion-safe:animate-pulse" />
        </div>
        <span className="sr-only">Loading…</span>
      </div>
    </div>
  );
}
