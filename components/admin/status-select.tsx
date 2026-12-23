import { Select } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils/cn";
import { LEAD_STATUS_LABELS, LEAD_STATUSES, type LeadStatus } from "@/types/lead";

interface StatusSelectProps {
  id?: string;
  value: LeadStatus;
  onChange: (status: LeadStatus) => void;
  disabled?: boolean;
  /** Accessible name when there is no visible <label>, e.g. "Status for Asha Rao". */
  "aria-label"?: string;
  className?: string;
}

function isLeadStatus(value: string): value is LeadStatus {
  return (LEAD_STATUSES as readonly string[]).includes(value);
}

export function StatusSelect({ value, onChange, className, ...props }: StatusSelectProps) {
  return (
    <Select
      {...props}
      value={value}
      onChange={(event) => {
        if (isLeadStatus(event.target.value)) {
          onChange(event.target.value);
        }
      }}
      className={cn("py-1.5", className)}
    >
      {LEAD_STATUSES.map((status) => (
        <option key={status} value={status}>
          {LEAD_STATUS_LABELS[status]}
        </option>
      ))}
    </Select>
  );
}
