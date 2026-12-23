import { cn } from "@/lib/utils/cn";
import { LEAD_STATUS_LABELS, type LeadStatus } from "@/types/lead";

const STATUS_STYLES: Record<LeadStatus, string> = {
  new: "bg-ops-info-bg text-ops-info ring-ops-info/20",
  contacted: "bg-ops-warning-bg text-ops-warning ring-ops-warning/20",
  qualified: "bg-ops-success-bg text-ops-success ring-ops-success/20",
  lost: "bg-ops-alt text-ops-secondary ring-ops-line",
};

export function StatusBadge({ status, className }: { status: LeadStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        STATUS_STYLES[status],
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {LEAD_STATUS_LABELS[status]}
    </span>
  );
}
