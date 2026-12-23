import type { Metadata } from "next";
import { WebhooksDashboard } from "@/components/admin/webhooks-dashboard";

export const metadata: Metadata = {
  title: "Webhooks | LeadDesk",
};

export default function AdminWebhooksPage() {
  return <WebhooksDashboard />;
}
