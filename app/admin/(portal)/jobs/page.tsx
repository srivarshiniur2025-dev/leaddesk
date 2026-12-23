import type { Metadata } from "next";
import { JobsDashboard } from "@/components/admin/jobs-dashboard";

export const metadata: Metadata = {
  title: "Scheduled Jobs | LeadDesk",
};

export default function AdminJobsPage() {
  return <JobsDashboard />;
}
