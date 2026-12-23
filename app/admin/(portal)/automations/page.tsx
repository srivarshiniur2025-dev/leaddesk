import type { Metadata } from "next";
import { AutomationsDashboard } from "@/components/admin/automations-dashboard";

export const metadata: Metadata = {
  title: "Automations | LeadDesk",
};

export default function AdminAutomationsPage() {
  return <AutomationsDashboard />;
}
