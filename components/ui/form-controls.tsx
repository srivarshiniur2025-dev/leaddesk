import type { ComponentProps } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

// Shared look for every text-like control. Invalid styling is driven by the
// aria-invalid attribute, so the visual state always matches what assistive
// technology announces.
const controlClasses = cn(
  "block w-full rounded-lg border border-ops-line bg-ops-surface px-3.5 py-2.5 text-base text-ops-ink shadow-none sm:text-sm",
  "placeholder:text-ops-muted",
  "transition-colors duration-150",
  "focus:border-ops-accent focus:outline-none focus:ring-3 focus:ring-ops-accent/15",
  "aria-[invalid=true]:border-ops-danger aria-[invalid=true]:focus:border-ops-danger aria-[invalid=true]:focus:ring-ops-danger/15",
  "disabled:cursor-not-allowed disabled:bg-ops-alt disabled:text-ops-secondary",
);

// React 19 passes `ref` as a normal prop, so React Hook Form's `register()`
// ref reaches the DOM element without forwardRef.
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlClasses, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={cn(controlClasses, "resize-y", className)} {...props} />
  );
}

export function Select({
  className,
  children,
  ...props
}: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(controlClasses, "cursor-pointer appearance-none pr-10", className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-ops-secondary" />
    </div>
  );
}
