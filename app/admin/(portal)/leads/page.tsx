import type { Metadata } from "next";
import { Suspense } from "react";
import { LeadsDashboard } from "@/components/admin/leads-dashboard";

export const metadata: Metadata = {
  title: "Leads | LeadDesk",
};

export default function AdminLeadsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-ops-secondary">Loading leads…</p>}>
      <LeadsDashboard />
    </Suspense>
  );
}
