"use client";

import { useState } from "react";
import { formatIst, Pill } from "@/components/operations/operations-ui";
import { ChevronDownIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";
import {
  LIMITATION_SEVERITIES,
  LIMITATION_STATUSES,
  type Limitation,
  type LimitationSeverity,
  type LimitationStatus,
} from "@/types/operations";

const SEVERITY_BAR: Record<LimitationSeverity, string> = {
  high: "bg-ops-danger",
  medium: "bg-ops-warning",
  low: "bg-ops-info",
};

const SEVERITY_TONE = { high: "danger", medium: "warning", low: "info" } as const;
const STATUS_TONE = { open: "warning", mitigated: "info", resolved: "success" } as const;
const STATUS_LABEL: Record<LimitationStatus, string> = { open: "Open", mitigated: "Mitigated", resolved: "Resolved" };

type Filter<T> = T | "all";

function FilterGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: Filter<T>;
  onChange: (value: Filter<T>) => void;
}) {
  return (
    <div role="group" aria-label={`Filter by ${label}`} className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">{label}</span>
      {(["all", ...options] as Filter<T>[]).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors duration-150",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent",
            value === option
              ? "border-ops-accent bg-ops-accent text-white"
              : "border-ops-line bg-ops-surface text-ops-secondary hover:bg-ops-alt hover:text-ops-ink",
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function OperationsLimitations({ limitations }: { limitations: Limitation[] }) {
  const [severity, setSeverity] = useState<Filter<LimitationSeverity>>("all");
  const [status, setStatus] = useState<Filter<LimitationStatus>>("all");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const visible = limitations.filter(
    (item) => (severity === "all" || item.severity === severity) && (status === "all" || item.status === status),
  );
  const openHigh = limitations.filter((item) => item.severity === "high" && item.status === "open").length;

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section aria-labelledby="remaining-limitations" className="mt-10">
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="remaining-limitations" className="text-lg font-semibold tracking-[-0.01em] text-ops-ink">
            Remaining limitations
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ops-secondary">
            Known constraints before the system can be considered production-ready.{" "}
            <span className="tabular-nums">{openHigh}</span> high-severity {openHigh === 1 ? "item is" : "items are"} open.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-5">
          <FilterGroup label="Severity" options={LIMITATION_SEVERITIES} value={severity} onChange={setSeverity} />
          <FilterGroup label="Status" options={LIMITATION_STATUSES} value={status} onChange={setStatus} />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-ops-line bg-ops-surface shadow-[0_1px_2px_rgba(23,26,31,0.04)]">
        {visible.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-ops-secondary">No limitations match these filters.</p>
        ) : (
          <ul className="divide-y divide-ops-line">
            {visible.map((item) => {
              const isOpen = expanded.has(item.id);
              return (
                <li key={item.id} className="relative">
                  <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-[3px]", SEVERITY_BAR[item.severity])} />
                  <div className="px-5 py-5 sm:px-7">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-6">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-semibold text-ops-ink">{item.title}</h3>
                          <Pill tone={SEVERITY_TONE[item.severity]} className="capitalize">
                            {item.severity} severity
                          </Pill>
                          <Pill tone={STATUS_TONE[item.status]}>{STATUS_LABEL[item.status]}</Pill>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-ops-ink">{item.description}</p>
                        <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm md:grid-cols-2">
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">Impact</dt>
                            <dd className="mt-0.5 leading-relaxed text-ops-secondary">{item.impact}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-[0.08em] text-ops-muted">Next action</dt>
                            <dd className="mt-0.5 leading-relaxed text-ops-ink">{item.recommendedAction}</dd>
                          </div>
                        </dl>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggle(item.id)}
                        aria-expanded={isOpen}
                        aria-controls={`limitation-${item.id}`}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-start rounded-lg px-2 py-1 text-sm font-medium text-ops-accent transition-colors duration-150 hover:bg-ops-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent"
                      >
                        {isOpen ? "Hide details" : "Details"}
                        <ChevronDownIcon className={cn("size-4 transition-transform duration-150", isOpen && "rotate-180")} />
                      </button>
                    </div>

                    {isOpen && (
                      <div id={`limitation-${item.id}`} className="mt-4 rounded-lg bg-ops-alt px-4 py-3.5 text-sm leading-relaxed">
                        <p className="text-ops-ink">{item.details}</p>
                        <p className="mt-2 text-ops-secondary">
                          <span className="font-medium text-ops-ink">Evidence:</span> {item.evidence}
                          {item.evidenceAt && <span className="tabular-nums"> ({formatIst(item.evidenceAt)})</span>}
                        </p>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
