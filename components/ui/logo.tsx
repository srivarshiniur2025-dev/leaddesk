import { cn } from "@/lib/utils/cn";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span
        aria-hidden="true"
        className="relative flex size-8 items-center justify-center rounded-[10px] bg-[image:var(--gradient-primary)] shadow-[0_0_18px_rgb(139_92_246_/_0.45)]"
      >
        <span className="size-3.5 rotate-12 rounded-[3px] border border-white/80 bg-white/20" />
      </span>
      <span className="text-[16px] font-semibold tracking-[-0.02em] text-ops-ink">
        LeadDesk
      </span>
    </span>
  );
}
