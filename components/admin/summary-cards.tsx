import type { ComponentType, SVGProps } from "react";
import { CheckBadgeIcon, InboxIcon, PhoneIcon, UsersIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";
import type { LeadSummary } from "@/types/lead";

interface CardDefinition {
  label: string;
  value: (summary: LeadSummary) => number;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  iconClassName: string;
}

const CARDS: CardDefinition[] = [
  {
    label: "Total leads",
    value: (summary) => summary.total,
    Icon: UsersIcon,
    iconClassName: "bg-ops-alt text-ops-ink",
  },
  {
    label: "New",
    value: (summary) => summary.byStatus.new,
    Icon: InboxIcon,
    iconClassName: "bg-ops-info-bg text-ops-info",
  },
  {
    label: "Contacted",
    value: (summary) => summary.byStatus.contacted,
    Icon: PhoneIcon,
    iconClassName: "bg-ops-warning-bg text-ops-warning",
  },
  {
    label: "Qualified",
    value: (summary) => summary.byStatus.qualified,
    Icon: CheckBadgeIcon,
    iconClassName: "bg-ops-success-bg text-ops-success",
  },
];

const numberFormatter = new Intl.NumberFormat("en-IN");

/** Counts across all leads, not just the filtered ones. Shows placeholders until the first load. */
export function SummaryCards({ summary }: { summary: LeadSummary | null }) {
  return (
    <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {CARDS.map(({ label, value, Icon, iconClassName }) => (
        <div
          key={label}
          className="flex items-center gap-4 rounded-xl border border-ops-line bg-ops-surface p-4 shadow-[0_1px_2px_rgba(23,26,31,0.04)] sm:p-5"
        >
          <span
            className={cn(
              "hidden size-10 shrink-0 items-center justify-center rounded-lg sm:flex",
              iconClassName,
            )}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <dt className="truncate text-sm font-medium text-ops-secondary">{label}</dt>
            <dd className="mt-0.5 text-2xl font-semibold tracking-tight text-ops-ink tabular-nums">
              {summary ? (
                numberFormatter.format(value(summary))
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-7 w-12 rounded bg-ops-line align-middle motion-safe:animate-pulse"
                  />
                  <span className="sr-only">Loading</span>
                </>
              )}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
