import type { ComponentType, SVGProps } from "react";
import { Sparkline } from "@/components/admin/charts";
import { CheckBadgeIcon, InboxIcon, PhoneIcon, UsersIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";
import type { LeadSummary } from "@/types/lead";

interface CardDefinition {
  label: string;
  value: (summary: LeadSummary) => number;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  iconClassName: string;
  tone: string;
}

const CARDS: CardDefinition[] = [
  {
    label: "Total leads",
    value: (summary) => summary.total,
    Icon: UsersIcon,
    iconClassName: "border-[#8f43e3]/40 bg-[#8f43e3]/25 text-[#c084fc]",
    tone: "143 67 227",
  },
  {
    label: "New",
    value: (summary) => summary.byStatus.new,
    Icon: InboxIcon,
    iconClassName: "border-[#2e73f7]/40 bg-[#2e73f7]/25 text-[#60a5fa]",
    tone: "46 115 247",
  },
  {
    label: "Contacted",
    value: (summary) => summary.byStatus.contacted,
    Icon: PhoneIcon,
    iconClassName: "border-[#0bd1f6]/40 bg-[#0bd1f6]/25 text-[#22d3ee]",
    tone: "11 209 246",
  },
  {
    label: "Qualified",
    value: (summary) => summary.byStatus.qualified,
    Icon: CheckBadgeIcon,
    iconClassName: "border-[#e879f9]/40 bg-[#e879f9]/25 text-[#e879f9]",
    tone: "232 121 249",
  },
];

const numberFormatter = new Intl.NumberFormat("en-IN");

/** Counts across all leads, not just the filtered ones. Shows placeholders until the first load. */
export function SummaryCards({
  summary,
  sparkline,
}: {
  summary: LeadSummary | null;
  sparkline?: number[];
}) {
  return (
    <dl className="ops-stagger grid grid-cols-2 gap-4 xl:grid-cols-4">
      {CARDS.map(({ label, value, Icon, iconClassName, tone }) => (
        <div
          key={label}
          className="ops-glass ops-stat-tint flex min-h-[84px] items-center gap-4 p-4 sm:p-5"
          style={{ ["--tone" as string]: tone }}
        >
          <span
            className={cn(
              "hidden size-11 shrink-0 items-center justify-center rounded-[10px] border sm:flex",
              iconClassName,
            )}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <dt className="truncate text-[13px] font-medium text-ops-secondary">{label}</dt>
            <dd className="ops-metric mt-0.5 flex items-end justify-between gap-2 text-ops-ink">
              {summary ? (
                numberFormatter.format(value(summary))
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-7 w-12 rounded bg-ops-alt align-middle motion-safe:animate-pulse"
                  />
                  <span className="sr-only">Loading</span>
                </>
              )}
              {sparkline && sparkline.length > 0 && <Sparkline values={sparkline} />}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
