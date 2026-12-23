import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdminSession } from "@/lib/auth/session";

// Session cookies must be checked before any admin HTML is sent, so an
// unauthenticated request redirects instead of streaming a shell first.
export const instant = false;

export default async function AdminPortalLayout({ children }: { children: ReactNode }) {
  await requireAdminSession();
  return <AdminShell>{children}</AdminShell>;
}
