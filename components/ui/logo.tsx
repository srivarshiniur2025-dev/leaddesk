import { cn } from "@/lib/utils/cn";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-[7px] bg-ops-accent text-[11px] font-semibold tracking-wide text-white"
      >
        LD
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em] text-ops-ink">
        LeadDesk
      </span>
    </div>
  );
}
