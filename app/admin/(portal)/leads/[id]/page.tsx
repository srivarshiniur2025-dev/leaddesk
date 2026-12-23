import type { Metadata } from "next";
import { Suspense } from "react";
import { LeadDetailView } from "@/components/admin/lead-detail-view";

export const metadata: Metadata = {
  title: "Lead details | LeadDesk",
};

export default function AdminLeadDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-ops-secondary">Loading lead…</p>}>
      <LeadDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LeadDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const preserved = new URLSearchParams();
  for (const key of ["search", "budget", "status", "page"] as const) {
    const value = query[key];
    if (typeof value === "string" && value) preserved.set(key, value);
  }

  return <LeadDetailView leadId={id} backQuery={preserved.toString()} />;
}
