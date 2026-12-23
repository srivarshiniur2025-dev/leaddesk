import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import type { DeploymentEnvironment } from "@/types/operations";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_CLASSES: Record<Tone, string> = {
  success: "bg-ops-success-bg text-ops-success",
  warning: "bg-ops-warning-bg text-ops-warning",
  danger: "bg-ops-danger-bg text-ops-danger",
  info: "bg-ops-info-bg text-ops-info",
  neutral: "bg-ops-alt text-ops-secondary ring-1 ring-inset ring-ops-line",
};

export const ENVIRONMENT_LABELS: Record<DeploymentEnvironment, string> = {
  production: "Production",
  preview: "Preview",
  development: "Development",
  local: "Local",
};

const istFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "23 Dec 2026, 06:30 pm IST" */
export function formatIst(iso: string): string {
  return `${istFormatter.format(new Date(iso))} IST`;
}

export function relativeTime(iso: string, now: number): string {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** Status label that never relies on colour alone: the text always says the state. */
export function Pill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
