import type { Metadata } from "next";
import { AnalyticsDashboard } from "@/components/admin/analytics-dashboard";

export const metadata: Metadata = {
  title: "Analytics | LeadDesk",
};

export default function AdminAnalyticsPage() {
  return <AnalyticsDashboard />;
}
